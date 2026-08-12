const {
  withAppBuildGradle,
  withDangerousMod,
} = require("@expo/config-plugins");
const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const KEYSTORE_DIR = "keystores";
const KEYSTORE_FILE = "planet-release-key.keystore";

/**
 * 从 versionName "X.Y.Z" 计算 versionCode = X*10000 + Y*100 + Z
 */
function versionNameToCode(versionName) {
  const parts = String(versionName || "").split(".");
  const major = parseInt(parts[0] ?? "0", 10) || 0;
  const minor = parseInt(parts[1] ?? "0", 10) || 0;
  const patch = parseInt(parts[2] ?? "0", 10) || 0;
  return major * 10000 + minor * 100 + patch;
}

module.exports = function withAndroidSigning(config) {
  config = withDangerousMod(config, [
    "android",
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      const srcKeystorePath = path.join(
        projectRoot,
        KEYSTORE_DIR,
        KEYSTORE_FILE,
      );
      const destKeystorePath = path.join(
        config.modRequest.platformProjectRoot,
        "app",
        KEYSTORE_FILE,
      );

      if (fs.existsSync(srcKeystorePath)) {
        if (!fs.existsSync(path.dirname(destKeystorePath))) {
          fs.mkdirSync(path.dirname(destKeystorePath), { recursive: true });
        }
        fs.copyFileSync(srcKeystorePath, destKeystorePath);
        // 打印 keystore 指纹，便于核验构建签名
        try {
          const storePassword =
            process.env.MYAPP_UPLOAD_STORE_PASSWORD || "unknown";
          const out = execSync(
            `keytool -list -v -keystore "${srcKeystorePath}" -storepass ${storePassword} -alias planet-release 2>&1`,
            { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
          );
          const sha256 = out.match(/SHA256: ([0-9A-F:]+)/i);
          console.log(
            `[android-signing] release keystore SHA-256 fingerprint: ${
              sha256 ? sha256[1] : "解析失败（请检查 MYAPP_UPLOAD_STORE_PASSWORD）"
            }`,
          );
        } catch (err) {
          console.warn(
            `[android-signing] 无法读取 keystore 指纹（可忽略）: ${err.message}`,
          );
        }
      }
      return config;
    },
  ]);

  config = withAppBuildGradle(config, async (config) => {
    if (config.modResults.language === "groovy") {
      let content = config.modResults.contents;

      const releaseSigningConfig = `
    release {
        storeFile file('${KEYSTORE_FILE}')
        storePassword System.getenv('MYAPP_UPLOAD_STORE_PASSWORD')
        keyAlias 'planet-release'
        keyPassword System.getenv('MYAPP_UPLOAD_KEY_PASSWORD')
        // 同时启用 v1 + v2 签名，确保 APK 携带 META-INF/*.RSA，
        // 以便应用内签名校验可以纯 JS 解析
        v1SigningEnabled true
        v2SigningEnabled true
    }`;

      // 1. 在 signingConfigs 块末尾插入 release 签名配置
      const signingConfigsStart = content.indexOf("signingConfigs {");
      if (signingConfigsStart !== -1) {
        let braceCount = 1;
        let pos = signingConfigsStart + "signingConfigs {".length;

        while (pos < content.length && braceCount > 0) {
          if (content[pos] === "{") braceCount++;
          if (content[pos] === "}") braceCount--;
          pos++;
        }

        if (braceCount === 0) {
          const insertPos = pos - 1;
          content =
            content.substring(0, insertPos) +
            releaseSigningConfig +
            content.substring(insertPos);
        }
      }

      // 2. 强制 release buildType 使用 release 签名（防御：防止 prebuild 生成的
      //    build.gradle 又把 release 指回 debug 签名）。
      //    从 `release {` 锚定非贪婪匹配，跳过块内注释行后再替换 signingConfig。
      content = content.replace(
        /release\s*\{[\s\S]*?signingConfig signingConfigs\.debug/,
        (match) =>
          match.replace(
            /signingConfig signingConfigs\.debug/,
            "signingConfig signingConfigs.release",
          ),
      );

      // 3. versionCode 自动递增：从 build.gradle 中的 versionName 计算常量，
      //    避免每次发版忘记递增 versionCode 导致覆盖安装被拒绝
      const versionNameMatch = content.match(/versionName\s+"([^"]+)"/);
      if (versionNameMatch) {
        const code = versionNameToCode(versionNameMatch[1]);
        content = content.replace(
          /versionCode\s+\d+/,
          `versionCode ${code} // 自动递增: ${versionNameMatch[1]} -> ${code}`,
        );
      }

      config.modResults.contents = content;
    }
    return config;
  });

  return config;
};

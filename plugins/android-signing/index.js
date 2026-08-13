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

      // 2. 修正 buildTypes 中 debug/release 的签名指向。
      //    旧实现用全文件非贪婪正则从第一个 `release {` 开始匹配，会把
      //    signingConfigs 块里刚插入的 `release {` 当作锚点，误替换到
      //    buildTypes.debug 的 signingConfig 行，最终得到 debug→release、
      //    release→debug 的错位配置（release 包被 debug 密钥签名）。
      //    这里先截取 buildTypes { ... } 块，再对其中的 debug/release 子块
      //    做独立的括号配对截取与替换，避免跨块误替换。
      const buildTypesStart = content.indexOf("buildTypes {");
      if (buildTypesStart !== -1) {
        const extractBlock = (src, anchor) => {
          const start = src.indexOf(anchor);
          if (start === -1) return null;
          let braceCount = 0;
          let p = start;
          for (; p < src.length; p++) {
            if (src[p] === "{") braceCount++;
            else if (src[p] === "}") {
              braceCount--;
              if (braceCount === 0) break;
            }
          }
          if (p >= src.length) return null;
          return { start, end: p + 1 };
        };

        const setSigningConfig = (block, from, to) => {
          if (block.includes(`signingConfig signingConfigs.${to}`)) {
            return block;
          }
          if (!block.includes(`signingConfig signingConfigs.${from}`)) {
            return block;
          }
          return block.replace(
            `signingConfig signingConfigs.${from}`,
            `signingConfig signingConfigs.${to}`,
          );
        };

        const buildTypesEnd = (() => {
          let braceCount = 1;
          let pos = buildTypesStart + "buildTypes {".length;
          while (pos < content.length && braceCount > 0) {
            if (content[pos] === "{") braceCount++;
            if (content[pos] === "}") braceCount--;
            pos++;
          }
          return braceCount === 0 ? pos : -1;
        })();

        if (buildTypesEnd !== -1) {
          const range = {
            start: buildTypesStart,
            end: buildTypesEnd,
          };
          let next = content;

          // release 块：debug 签名 → release 签名
          const releaseBlock = extractBlock(
            content.substring(range.start, range.end),
            "release {",
          );
          if (releaseBlock) {
            const absStart = range.start + releaseBlock.start;
            const absEnd = range.start + releaseBlock.end;
            const fixed = setSigningConfig(
              content.substring(absStart, absEnd),
              "debug",
              "release",
            );
            next =
              content.substring(0, absStart) +
              fixed +
              content.substring(absEnd);
          }

          // debug 块：防御性修复历史错误运行留下的 release 签名 → debug 签名
          const debugBlock = extractBlock(
            next.substring(range.start, range.end),
            "debug {",
          );
          if (debugBlock) {
            const absStart = range.start + debugBlock.start;
            const absEnd = range.start + debugBlock.end;
            const fixed = setSigningConfig(
              next.substring(absStart, absEnd),
              "release",
              "debug",
            );
            next = next.substring(0, absStart) + fixed + next.substring(absEnd);
          }

          if (next !== content) {
            content = next;
            console.log(
              "[android-signing] buildTypes signingConfig corrected",
            );
          }
        }
      }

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

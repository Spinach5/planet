const {
  withAppBuildGradle,
  withDangerousMod,
} = require("@expo/config-plugins");
const fs = require("fs");
const path = require("path");

const KEYSTORE_DIR = "keystores";
const KEYSTORE_FILE = "planet-release-key.keystore";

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
    }`;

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

      content = content.replace(
        /release\s*\{\s*signingConfig signingConfigs\.debug/,
        "release {\n            signingConfig signingConfigs.release",
      );

      config.modResults.contents = content;
    }
    return config;
  });

  return config;
};

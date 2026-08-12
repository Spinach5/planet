import ExpoModulesCore

public class SignatureInfoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SignatureInfo")

    // iOS 不支持 APK 安装，固定返回 null
    AsyncFunction("getInstalledAppSignature") {
      return nil
    }

    AsyncFunction("getApkSignature") { (_: String) in
      return nil
    }
  }
}

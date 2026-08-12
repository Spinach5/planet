import { requireOptionalNativeModule } from "expo-modules-core";
import { Platform } from "react-native";
import type { SignatureInfo } from "./SignatureInfo.types";

export interface NativeSignatureInfoModule {
  /**
   * 获取当前已安装 app 的签名信息（原生 PackageManager），
   * 获取失败返回 null
   */
  getInstalledAppSignature: () => Promise<SignatureInfo | null>;
  /**
   * 获取 APK 文件的签名信息（原生 PackageManager.getPackageArchiveInfo），
   * 文件不存在或不是有效 APK 返回 null
   */
  getApkSignature: (apkPath: string) => Promise<SignatureInfo | null>;
}

/**
 * 原生模块实例；未链接（如 iOS / 未重新 prebuild）时为 null，
 * 调用方降级为纯 JS 方案。
 */
const nativeModule =
  Platform.OS === "android"
    ? requireOptionalNativeModule<NativeSignatureInfoModule>("SignatureInfo")
    : null;

export default nativeModule;

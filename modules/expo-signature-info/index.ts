import SignatureInfoNative, {
    type NativeSignatureInfoModule,
} from "./src/SignatureInfoModule";
export type { SignatureInfo } from "./src/SignatureInfo.types";

const noop: NativeSignatureInfoModule = {
  getInstalledAppSignature: async () => Promise.resolve(null),
  getApkSignature: async () => Promise.resolve(null),
};

/**
 * 获取当前已安装 app 的签名信息
 * 未安装 / 原生模块不可用返回 null
 */
export async function getInstalledAppSignature() {
  return await (SignatureInfoNative ?? noop).getInstalledAppSignature();
}

/**
 * 获取 APK 文件的签名信息
 * 文件不存在或不是有效 APK 返回 null
 */
export async function getApkSignature(apkPath: string) {
  return await (SignatureInfoNative ?? noop).getApkSignature(apkPath);
}

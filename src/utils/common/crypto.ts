/**
 * SHA-256 工具（基于 crypto-js，RN/Web/SSR 通用）。
 * 用于远程配置的完整性校验（manifest 声明 sha256 时）。
 */
import CryptoJS from "crypto-js";

/** 计算字符串的 SHA-256 十六进制摘要。 */
export function sha256Hex(text: string): string {
  return CryptoJS.SHA256(text).toString(CryptoJS.enc.Hex);
}

/** 计算对象稳定 JSON 序列化后的 SHA-256。 */
export function sha256HexOfObject(obj: unknown): string {
  return sha256Hex(JSON.stringify(obj));
}

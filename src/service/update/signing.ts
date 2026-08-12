/**
 * 签名校验模块 — 下载安装前检测签名一致性
 *
 * - 已安装 app 签名：优先原生模块（expo-signature-info）实时获取，降级 AsyncStorage 缓存
 * - APK 签名：纯 JS 解析（v1 META-INF/*.RSA / v2 APK Signing Block），提取 X.509 证书
 * - 指纹：证书 DER 编码的 SHA-256（与 apksigner/keytool 输出的 SHA-256 digest 一致）
 */
import { runtimeLogger } from "@/utils/runtimeLogger";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system";
import { getInstalledAppSignature } from "expo-signature-info";

const SIGNATURE_CACHE_KEY = "installed_app_signature_v1";

export interface SignatureInfo {
  /** SHA-256 指纹，十六进制字符串 */
  fingerprint: string;
  /** 证书 DN（Distinguished Name），如 "CN=Android Debug, OU=Android, C=US" */
  certificateDN: string;
  /** 证书有效期起始 YYYY-MM-DD */
  validFrom: string;
  /** 证书有效期截止 YYYY-MM-DD */
  validTo: string;
  /** 是否为 Android debug 签名 */
  isDebug: boolean;
}

export interface VerifyResult {
  /** true=一致；false=不一致；null=无法校验（无参考签名或 APK 无法解析） */
  matched: boolean | null;
  /** 已安装 app 的参考签名指纹 */
  installedSig: string | null;
  /** 下载 APK 的签名信息 */
  apkSig: SignatureInfo | null;
}

/** 签名冲突专用错误，供 UI 层展示引导弹窗 */
export class SignatureMismatchError extends Error {
  constructor(
    message: string,
    public readonly isDebugBuild = false,
  ) {
    super(message);
    this.name = "SignatureMismatchError";
  }
}

// ==================== SHA-256（纯 JS） ====================

const K256 = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr(x: number, n: number): number {
  return ((x >>> n) | (x << (32 - n))) >>> 0;
}

function sha256Hex(bytes: Uint8Array): string {
  const bitLen = bytes.length * 8;
  // 填充：0x80 + 若干 0x00 + 8 字节大端位长，使总长对齐 64 字节
  let paddedLen = bytes.length + 1 + 8;
  paddedLen += (64 - (paddedLen % 64)) % 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  // 写入 64 位位长（APK < 512MB，高 32 位恒为 0）
  for (let i = 0; i < 4; i++) {
    padded[paddedLen - 4 + i] = (bitLen >>> ((3 - i) * 8)) & 0xff;
  }

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let i = 0; i < paddedLen; i += 64) {
    for (let t = 0; t < 16; t++) {
      const j = i + t * 4;
      w[t] =
        ((padded[j] << 24) |
          (padded[j + 1] << 16) |
          (padded[j + 2] << 8) |
          padded[j + 3]) >>>
        0;
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K256[t] + w[t]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((x) => (x >>> 0).toString(16).padStart(8, "0"))
    .join("");
}

// ==================== ASN.1 DER 解析（最小实现） ====================

interface DerNode {
  /** 完整 tag 字节（含 class/constructed 位） */
  tag: number;
  /** 原始 value 字节（不含 tag 与 length） */
  value: Uint8Array;
  /** constructed tag 的子节点 */
  children: DerNode[];
  /** tag 在传入数组中的起始偏移 */
  start: number;
  /** value 结束后的偏移 */
  end: number;
}

function parseDer(
  buf: Uint8Array,
  offset: number,
  limit: number,
): DerNode | null {
  if (offset + 2 > limit) return null;
  const tag = buf[offset];
  let pos = offset + 1;
  const lenByte = buf[pos];
  pos++;
  let len: number;
  if (lenByte < 0x80) {
    len = lenByte;
  } else {
    const numBytes = lenByte & 0x7f;
    if (numBytes === 0 || pos + numBytes > limit) return null;
    len = 0;
    for (let i = 0; i < numBytes; i++) {
      len = len * 256 + buf[pos];
      pos++;
    }
  }
  const valueStart = pos;
  const valueEnd = pos + len;
  if (valueEnd > limit) return null;

  const node: DerNode = {
    tag,
    value: buf.subarray(valueStart, valueEnd),
    children: [],
    start: offset,
    end: valueEnd,
  };

  if ((tag & 0x20) !== 0) {
    let childOffset = valueStart;
    while (childOffset < valueEnd) {
      const child = parseDer(buf, childOffset, valueEnd);
      if (!child) break;
      node.children.push(child);
      childOffset = child.end;
    }
  }
  return node;
}

const OID_LABELS: Record<string, string> = {
  "2.5.4.3": "CN",
  "2.5.4.6": "C",
  "2.5.4.7": "L",
  "2.5.4.8": "ST",
  "2.5.4.10": "O",
  "2.5.4.11": "OU",
};

function oidToString(node: DerNode): string {
  const b = node.value;
  if (b.length === 0) return "";
  let s = `${Math.floor(b[0] / 40)}.${b[0] % 40}`;
  let val = 0;
  for (let i = 1; i < b.length; i++) {
    val = val * 128 + (b[i] & 0x7f);
    if ((b[i] & 0x80) === 0) {
      s += `.${String(val)}`;
      val = 0;
    }
  }
  return s;
}

function derString(node: DerNode): string {
  let s = "";
  for (const byte of node.value) s += String.fromCharCode(byte);
  return s;
}

/** 解析 X.509 Name（SEQUENCE OF SET OF AttributeTypeAndValue）为 DN 字符串 */
function nameToDn(name: DerNode | undefined): string {
  if (!name) return "";
  const parts: string[] = [];
  for (const rdn of name.children) {
    for (const atv of rdn.children) {
      if (atv.tag !== 0x30 || atv.children.length < 2) continue;
      const oid = oidToString(atv.children[0]);
      const label = OID_LABELS[oid] ?? oid;
      parts.push(`${label}=${derString(atv.children[1])}`);
    }
  }
  return parts.join(", ");
}

/** 解析 UTCTime(0x17) / GeneralizedTime(0x18) 为 YYYY-MM-DD */
function parseTime(node: DerNode | undefined): string {
  if (!node) return "";
  const raw = derString(node)
    .replace(/Z$/, "")
    .replace(/[+-]\d{4}$/, "");
  try {
    if (node.tag === 0x17 && raw.length >= 12) {
      const yy = parseInt(raw.slice(0, 2), 10);
      const year = yy >= 50 ? 1900 + yy : 2000 + yy;
      return `${String(year)}-${raw.slice(2, 4)}-${raw.slice(4, 6)}`;
    }
    if (node.tag === 0x18 && raw.length >= 14) {
      return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
    }
  } catch {
    // ignore
  }
  return "";
}

/** 解析 X.509 证书（DER），提取签名信息 */
function buildSignatureInfo(certBytes: Uint8Array): SignatureInfo {
  const fingerprint = sha256Hex(certBytes);
  const root = parseDer(certBytes, 0, certBytes.length);
  let certificateDN = "";
  let validFrom = "";
  let validTo = "";
  if (root?.tag === 0x30 && root.children.length >= 3) {
    const tbs = root.children[0];
    if (tbs.tag === 0x30) {
      let idx = 0;
      if (tbs.children[idx]?.tag === 0xa0) idx++;
      idx++; // serialNumber
      idx++; // signatureAlgorithm
      const issuer = tbs.children[idx] as DerNode | undefined;
      idx++;
      const validity = tbs.children[idx] as DerNode | undefined;
      idx++;
      const subject = tbs.children[idx] as DerNode | undefined;
      if (validity?.tag === 0x30 && validity.children.length >= 2) {
        validFrom = parseTime(validity.children[0]);
        validTo = parseTime(validity.children[1]);
      }
      // 优先取 subject，取不到则回退 issuer
      const dn = nameToDn(subject);
      certificateDN = dn || nameToDn(issuer);
    }
  }
  return {
    fingerprint,
    certificateDN,
    validFrom,
    validTo,
    isDebug: containsAscii(certBytes, "Android Debug"),
  };
}

function containsAscii(buf: Uint8Array, needle: string): boolean {
  outer: for (let i = 0; i <= buf.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (buf[i + j] !== needle.charCodeAt(j)) continue outer;
    }
    return true;
  }
  return false;
}

// ==================== APK 签名提取 ====================

/**
 * 在给定字节范围内扫描第一个有效的 X.509 证书（DER 编码）。
 * 证书以 SEQUENCE(0x30) 开始，tbsCertificate(SEQUENCE) 为第一个子节点，
 * 且存在签名算法(SEQUENCE)。通过完整 DER 解析校验，避免误匹配压缩数据。
 */
function scanForCert(
  bytes: Uint8Array,
  start: number,
  end: number,
): Uint8Array | null {
  const limit = Math.min(end, bytes.length);
  for (let p = start; p < limit - 4; p++) {
    if (bytes[p] !== 0x30) continue;
    // 预检长度（真实 X.509 证书通常 300B~3KB）
    const lenByte = bytes[p + 1];
    let len = 0;
    let header = 2; // tag + 1 字节长度
    if (lenByte < 0x80) {
      len = lenByte;
    } else {
      const numBytes = lenByte & 0x7f;
      if (numBytes === 0 || numBytes > 2) continue;
      if (p + 2 + numBytes > limit) continue;
      header = 2 + numBytes;
      for (let i = 0; i < numBytes; i++) len = len * 256 + bytes[p + 2 + i];
    }
    if (len < 200 || len > 8192 || p + header + len > limit) continue;

    const node = parseDer(bytes, p, p + header + len);
    if (
      node?.tag === 0x30 &&
      node.children.length >= 3 &&
      node.children[0]?.tag === 0x30 && // tbsCertificate
      node.children[1]?.tag === 0x30 && // signatureAlgorithm
      (node.children[2]?.tag === 0x03 || node.children[2]?.tag === 0x05) // signatureValue
    ) {
      return bytes.subarray(p, node.end);
    }
  }
  return null;
}

/** v1：解压 META-INF/*.RSA|DSA|EC|DER，从中提取签名证书 */
async function extractV1Cert(bytes: Uint8Array): Promise<Uint8Array | null> {
  const fflate = await import("fflate");
  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = fflate.unzipSync(bytes);
  } catch {
    return null;
  }
  const sigEntry = Object.entries(unzipped).find(
    ([name]) =>
      name.startsWith("META-INF/") &&
      /\.(rsa|dsa|ec|der)$/i.test(name) &&
      !name.toUpperCase().endsWith(".SF"),
  );
  if (!sigEntry) return null;
  // PKCS#7 文件内直接扫描证书，无需解析 SignedData 结构
  return scanForCert(sigEntry[1], 0, sigEntry[1].length);
}

/** v2/v3：解析 APK Signing Block，提取签名证书 */
function extractV2Cert(bytes: Uint8Array): Uint8Array | null {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const len = bytes.length;

  // 1. 定位 EOCD（签名 0x06054b50），通常在文件末尾 22~65557 字节内
  let eocd = -1;
  const searchStart = Math.max(0, len - 65557);
  for (let i = len - 22; i >= searchStart; i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) return null;
  const cdOffset = dv.getUint32(eocd + 16, true);
  if (cdOffset < 32) return null;

  // 2. 校验 magic：APK Signing Block 紧邻中央目录之前
  const magic = "APK Sig Block 42";
  for (let i = 0; i < 16; i++) {
    if (bytes[cdOffset - 16 + i] !== magic.charCodeAt(i)) return null;
  }

  // 3. 在块内反向扫描 v2(0x7109871a) / v3(0x7109871b) 签名块 ID
  const blockStart = Math.max(0, cdOffset - 4 * 1024 * 1024);
  let idPos = -1;
  for (let i = cdOffset - 24; i >= blockStart; i--) {
    const v = dv.getUint32(i, true);
    if (v === 0x7109871a || v === 0x7109871b) {
      idPos = i;
      break;
    }
  }
  if (idPos === -1) return null;

  // 4. 确定 ID-value 对的值区间：部分构建工具用 8 字节长度，标准为 4 字节，都尝试
  const candidates: Array<[number, number]> = [];
  const tryLen = (lenAt: number, width: 8 | 4) => {
    if (lenAt < blockStart || lenAt + width > cdOffset - 24) return;
    const pairLen =
      width === 8
        ? dv.getUint32(lenAt, true) +
          dv.getUint32(lenAt + 4, true) * 0x100000000
        : dv.getUint32(lenAt, true);
    if (pairLen <= 0 || pairLen > 8 * 1024 * 1024) return;
    const valueStart = idPos + 4;
    const valueEnd = valueStart + pairLen;
    if (valueEnd > cdOffset - 24 || valueStart >= valueEnd) return;
    candidates.push([valueStart, valueEnd]);
  };
  tryLen(idPos - 8, 8);
  tryLen(idPos - 4, 4);

  // 5. 在候选值区间内扫描证书；都失败则在整个块内扫描兜底
  for (const [s, e] of candidates) {
    const cert = scanForCert(bytes, s, e);
    if (cert) return cert;
  }
  return scanForCert(bytes, blockStart, cdOffset - 24);
}

/**
 * 获取 APK 文件的签名信息
 * 依次尝试 v1（META-INF/*.RSA）与 v2（APK Signing Block），
 * 文件不存在或无法解析返回 null
 */
export async function getApkSignature(
  apkPath: string,
): Promise<SignatureInfo | null> {
  try {
    const file = new FileSystem.File(apkPath);
    if (!file.exists) return null;
    const bytes = file.bytesSync();
    let cert = await extractV1Cert(bytes);
    cert ??= extractV2Cert(bytes);
    if (!cert) return null;
    return buildSignatureInfo(cert);
  } catch (err) {
    runtimeLogger.warn("Signing", "[getApkSignature] failed", err);
    return null;
  }
}

// ==================== 已安装签名（参考值） ====================

/** 从缓存读取已安装 app 的参考签名（首次更新后由 recordApkSignature 写入） */
export async function getInstalledSignatureInfo(): Promise<SignatureInfo | null> {
  // 优先通过原生模块实时获取（最准确，覆盖存量用户）
  try {
    const nativeSig = await getInstalledAppSignature();
    if (nativeSig?.fingerprint) {
      return {
        fingerprint: nativeSig.fingerprint,
        certificateDN: nativeSig.certificateDN,
        validFrom: nativeSig.validFrom,
        validTo: nativeSig.validTo,
        isDebug: nativeSig.certificateDN.includes("Android Debug"),
      };
    }
  } catch (err) {
    runtimeLogger.warn("Signing", "[native signature] failed", err);
  }

  // 降级：从缓存读取（原生模块不可用时）
  try {
    const raw = await AsyncStorage.getItem(SIGNATURE_CACHE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<SignatureInfo>;
    if (!data.fingerprint) return null;
    return {
      fingerprint: data.fingerprint,
      certificateDN: data.certificateDN ?? "",
      validFrom: data.validFrom ?? "",
      validTo: data.validTo ?? "",
      isDebug: data.isDebug ?? false,
    };
  } catch {
    return null;
  }
}

/** 已安装 app 的签名指纹，无记录返回 null */
export async function getInstalledSignatureDigest(): Promise<string | null> {
  const info = await getInstalledSignatureInfo();
  return info?.fingerprint ?? null;
}

/** 已安装 app 是否为 debug 签名 */
export async function isInstalledDebug(): Promise<boolean> {
  const info = await getInstalledSignatureInfo();
  return info?.isDebug ?? false;
}

/**
 * 首次启动时记录已安装 app 的签名（存量用户兼容）。
 * 原生模块可用时读取真实签名写入缓存，供离线降级场景使用。
 */
export async function recordInstalledSignature(): Promise<void> {
  try {
    const sig = await getInstalledAppSignature();
    if (sig?.fingerprint) {
      const info: SignatureInfo = {
        fingerprint: sig.fingerprint,
        certificateDN: sig.certificateDN,
        validFrom: sig.validFrom,
        validTo: sig.validTo,
        isDebug: sig.certificateDN.includes("Android Debug"),
      };
      await AsyncStorage.setItem(SIGNATURE_CACHE_KEY, JSON.stringify(info));
      runtimeLogger.info(
        "Signing",
        `[recordInstalledSignature] fingerprint=${info.fingerprint}`,
      );
    }
  } catch (err) {
    runtimeLogger.warn("Signing", "[recordInstalledSignature] failed", err);
  }
}

/**
 * 记录 APK 签名作为后续更新的参考签名。
 * 在安装校验通过后调用；首次安装（无参考）时也会记录，供下一次更新比对。
 */
export async function recordApkSignature(apkPath: string): Promise<boolean> {
  const sig = await getApkSignature(apkPath);
  if (!sig) return false;
  try {
    await AsyncStorage.setItem(SIGNATURE_CACHE_KEY, JSON.stringify(sig));
    runtimeLogger.info(
      "Signing",
      `[record] fingerprint=${sig.fingerprint} isDebug=${String(sig.isDebug)}`,
    );
    return true;
  } catch (err) {
    runtimeLogger.warn("Signing", "[record] failed", err);
    return false;
  }
}

/** 校验 APK 签名是否与已安装 app 一致 */
export async function verifySignature(apkPath: string): Promise<VerifyResult> {
  const installedSig = await getInstalledSignatureDigest();
  const apkSig = await getApkSignature(apkPath);
  if (!installedSig || !apkSig) {
    return { matched: null, installedSig, apkSig };
  }
  return {
    matched: apkSig.fingerprint === installedSig,
    installedSig,
    apkSig,
  };
}

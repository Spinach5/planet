/**
 * 更新包哈希工具 — 为大文件提供流式 SHA-256 与原生 MD5 计算
 *
 * - `sha256Hex`: 一次性 SHA-256（小数据，如签名证书 DER）
 * - `fileSha256Hex`: 通过 FileHandle 分块流式计算文件 SHA-256，
 *   避免把 100MB+ 的 APK/ZIP 一次性读入 JS 内存
 * - `fileMd5Hex`: 使用 expo-file-system 原生 `File.md5`（64KB 分块流式计算）
 */
import type { File } from "expo-file-system";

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

/** 增量 SHA-256（支持分块 update，最后 digest 输出十六进制） */
class IncrementalSha256 {
  private h0 = 0x6a09e667;
  private h1 = 0xbb67ae85;
  private h2 = 0x3c6ef372;
  private h3 = 0xa54ff53a;
  private h4 = 0x510e527f;
  private h5 = 0x9b05688c;
  private h6 = 0x1f83d9ab;
  private h7 = 0x5be0cd19;

  private buffer = new Uint8Array(64);
  private buffered = 0;
  private totalBits = 0;

  update(chunk: Uint8Array): void {
    this.totalBits += chunk.length * 8;
    let offset = 0;
    // 先补齐内部缓冲
    if (this.buffered > 0) {
      const need = 64 - this.buffered;
      const take = Math.min(need, chunk.length);
      this.buffer.set(chunk.subarray(0, take), this.buffered);
      this.buffered += take;
      offset = take;
      if (this.buffered === 64) {
        this.process(this.buffer);
        this.buffered = 0;
      }
    }
    // 完整块直接处理
    while (offset + 64 <= chunk.length) {
      this.process(chunk.subarray(offset, offset + 64));
      offset += 64;
    }
    // 剩余部分进缓冲
    if (offset < chunk.length) {
      this.buffer.set(chunk.subarray(offset), 0);
      this.buffered = chunk.length - offset;
    }
  }

  private process(block: Uint8Array): void {
    const w = new Uint32Array(64);
    for (let t = 0; t < 16; t++) {
      const j = t * 4;
      w[t] =
        ((block[j] << 24) |
          (block[j + 1] << 16) |
          (block[j + 2] << 8) |
          block[j + 3]) >>>
        0;
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }

    let a = this.h0;
    let b = this.h1;
    let c = this.h2;
    let d = this.h3;
    let e = this.h4;
    let f = this.h5;
    let g = this.h6;
    let h = this.h7;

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

    this.h0 = (this.h0 + a) >>> 0;
    this.h1 = (this.h1 + b) >>> 0;
    this.h2 = (this.h2 + c) >>> 0;
    this.h3 = (this.h3 + d) >>> 0;
    this.h4 = (this.h4 + e) >>> 0;
    this.h5 = (this.h5 + f) >>> 0;
    this.h6 = (this.h6 + g) >>> 0;
    this.h7 = (this.h7 + h) >>> 0;
  }

  digest(): string {
    const bitLen = this.totalBits;
    // 总长 = 已缓冲 + 0x80(1B) + 位长(8B)，向上对齐到 64 字节
    const paddedTotal = ((this.buffered + 9 + 63) >> 6) << 6;
    const paddingLen = paddedTotal - this.buffered;
    const padding = new Uint8Array(paddingLen);
    padding[0] = 0x80;
    // 位长写入填充区最后 8 字节（高 32 位文件 < 512GB 恒为 0）
    for (let i = 0; i < 4; i++) {
      padding[paddingLen - 8 + i] = 0;
      padding[paddingLen - 4 + i] = (bitLen >>> ((3 - i) * 8)) & 0xff;
    }
    const tail = new Uint8Array(paddedTotal);
    tail.set(this.buffer.subarray(0, this.buffered), 0);
    tail.set(padding, this.buffered);
    for (let i = 0; i < paddedTotal; i += 64) {
      this.process(tail.subarray(i, i + 64));
    }

    return [this.h0, this.h1, this.h2, this.h3, this.h4, this.h5, this.h6, this.h7]
      .map((x) => (x >>> 0).toString(16).padStart(8, "0"))
      .join("");
  }
}

/** 一次性 SHA-256（仅用于小数据，如签名证书 DER），输出十六进制 */
export function sha256Hex(bytes: Uint8Array): string {
  const sha = new IncrementalSha256();
  sha.update(bytes);
  return sha.digest();
}

/** 分块流式计算文件的 SHA-256，避免大文件一次性读入内存 */
export async function fileSha256Hex(file: File): Promise<string> {
  // 使用 ReadableStream 分块读取（每块异步），避免阻塞 JS 线程
  const reader = file.readableStream().getReader();
  const sha = new IncrementalSha256();
  try {
    let done = false;
    while (!done) {
      const { done: isDone, value } = await reader.read();
      done = isDone;
      if (!done && value) {
        sha.update(value);
      }
    }
  } finally {
    reader.releaseLock();
  }
  return sha.digest();
}

/** 使用原生实现计算文件 MD5（流式，无 JS 内存压力） */
export function fileMd5Hex(file: File): string {
  const md5 = file.md5;
  if (!md5) {
    throw new Error("无法计算文件 MD5");
  }
  return md5.toLowerCase();
}

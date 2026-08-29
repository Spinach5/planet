import { GITEE_BASE } from "@/config/api";
import { fileMd5Hex, fileSha256Hex } from "@/service/update/hash";
import {
  recordApkSignature,
  SignatureMismatchError,
  verifySignature,
} from "@/service/update/signing";
import { runtimeLogger } from "@/utils/runtimeLogger";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Application from "expo-application";
import Constants from "expo-constants";
import * as FileSystem from "expo-file-system";
import * as IntentLauncher from "expo-intent-launcher";
import { Platform } from "react-native";

const GITEE_CONFIG = {
  owner: "damn_2",
  repo: "planet",
};

const RELEASES_URL = `${GITEE_BASE}/api/v5/repos/${GITEE_CONFIG.owner}/${GITEE_CONFIG.repo}/releases/latest`;

const CACHED_APK_KEY = "cached_apk_v2";
const CHECK_CACHE_KEY = "update_check_cache_v2";
const CHECK_TTL_MS = 30 * 60 * 1000;

/** APK 最小可信大小：小于该值视为损坏 */
const MIN_APK_SIZE = 1024 * 1024;
/** 校验失败自动重试的最大下载次数（含首次） */
const MAX_DOWNLOAD_ATTEMPTS = 2;

export interface UpdateChecksum {
  algorithm: "md5" | "sha256";
  value: string;
}

export interface CheckResult {
  hasUpdate: boolean;
  name?: string;
  body?: string;
  downloadUrl?: string;
  remoteVersion?: string;
  isCached?: boolean;
  /** 下载包的预期校验值（来自 release 附带的 .md5/.sha256 或 body 约定格式） */
  checksum?: UpdateChecksum;
  /** 下载包的预期大小（字节，来自 release asset 元数据） */
  expectedSize?: number;
}

/** 下载完整性校验失败：提示重新下载 */
export class UpdateChecksumError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UpdateChecksumError";
  }
}

/** 安装包本身损坏/校验不通过：不再调起系统安装器 */
export class UpdatePackageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UpdatePackageError";
  }
}

export interface ExtractResult {
  apkPath: string;
  md5: string;
  size: number;
}

interface DownloadMeta {
  checksum?: UpdateChecksum | null;
  expectedSize?: number | null;
}

interface GiteeRelease {
  tag_name: string;
  name: string;
  body: string;
  assets: Array<{
    browser_download_url: string;
    name: string;
    size?: number;
  }>;
}

interface CachedApkInfo {
  version: string;
  apkPath: string;
  size: number;
  /** 缓存时记录的 APK MD5，缓存命中时用于二次校验 */
  md5?: string;
}

interface CheckCacheEntry {
  checkedAt: number;
  result: CheckResult;
}

// 注意：不能在模块顶层构造 Directory/File —— Web/SSR 环境无 expo-file-system
// 实现，顶层访问 Paths.cache 会直接抛错（OTA 更新仅在 Android 使用）。
// 改为惰性初始化，首次使用时才构造。
let cachedUpdateDir: FileSystem.Directory | null = null;
let cachedDlFile: FileSystem.File | null = null;
let cachedExtractDir: FileSystem.Directory | null = null;

function getUpdateDir(): FileSystem.Directory {
  cachedUpdateDir ??= new FileSystem.Directory(
    FileSystem.Paths.cache,
    "app_updates",
  );
  return cachedUpdateDir;
}

function getDlFile(): FileSystem.File {
  cachedDlFile ??= new FileSystem.File(getUpdateDir(), "update.bin");
  return cachedDlFile;
}

function getExtractDir(): FileSystem.Directory {
  cachedExtractDir ??= new FileSystem.Directory(getUpdateDir(), "extracted");
  return cachedExtractDir;
}

function ensureDir(dir: FileSystem.Directory): void {
  if (!dir.exists) {
    dir.create({ intermediates: true });
  }
}

function normalizeVersion(ver: string): string {
  return ver.replace(/^v/, "").replace(/-.*$/, "");
}

function versionToCode(ver: string): number {
  const parts = ver.split(".");
  const major = parseInt(parts[0] ?? "0", 10);
  const minor = parseInt(parts[1] ?? "0", 10);
  const patch = parseInt(parts[2] ?? "0", 10);
  return major * 10000 + minor * 100 + patch;
}

function getLocalVersion(): string {
  try {
    if (Platform.OS === "android") {
      return (
        Application.nativeApplicationVersion ??
        Constants.expoConfig?.version ??
        "0.0.0"
      );
    }
    return (
      Constants.expoConfig?.version ??
      Application.nativeApplicationVersion ??
      "0.0.0"
    );
  } catch {
    return "0.0.0";
  }
}

function getPackageName(): string {
  try {
    return Constants.expoConfig?.android?.package ?? "com.anonymous.Project";
  } catch {
    return "com.anonymous.Project";
  }
}

async function getCachedCheck(): Promise<CheckCacheEntry | null> {
  try {
    const raw = await AsyncStorage.getItem(CHECK_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CheckCacheEntry;
  } catch {
    return null;
  }
}

async function setCachedCheck(result: CheckResult): Promise<void> {
  try {
    const entry: CheckCacheEntry = { checkedAt: Date.now(), result };
    await AsyncStorage.setItem(CHECK_CACHE_KEY, JSON.stringify(entry));
  } catch {
    // ignore
  }
}

/**
 * 从 release 元数据中解析下载包的预期校验值。
 * 1) 优先同名 sidecar 文件（app-release.zip.md5 / .sha256 / .md5sum / .sha256sum）
 * 2) 降级 release body 中的约定格式：`MD5: <hex>` 或 `SHA256: <hex>`
 */
async function resolveChecksum(
  release: GiteeRelease,
  asset: { name: string },
): Promise<UpdateChecksum | null> {
  const sidecars: Array<{ suffix: string; algorithm: "md5" | "sha256" }> = [
    { suffix: ".md5", algorithm: "md5" },
    { suffix: ".sha256", algorithm: "sha256" },
    { suffix: ".md5sum", algorithm: "md5" },
    { suffix: ".sha256sum", algorithm: "sha256" },
  ];

  for (const { suffix, algorithm } of sidecars) {
    const sidecar = release.assets.find((a) => a.name === `${asset.name}${suffix}`);
    if (!sidecar) continue;
    try {
      const resp = await fetch(sidecar.browser_download_url);
      if (!resp.ok) continue;
      const text = (await resp.text()).trim();
      // sidecar 内容兼容 "纯 hex" 与 "hex  filename" 两种格式
      const hex = /[a-fA-F0-9]{32,64}\b/.exec(text)?.[0];
      const expectedLen = algorithm === "md5" ? 32 : 64;
      if (hex?.length === expectedLen) {
        runtimeLogger.info(
          "Update",
          `[resolveChecksum] sidecar ${algorithm}=${hex}`,
        );
        return { algorithm, value: hex.toLowerCase() };
      }
    } catch (err) {
      runtimeLogger.warn("Update", "[resolveChecksum] sidecar fetch failed", err);
    }
  }

  const body = release.body;
  const md5 = /(?:MD5|md5)\s*[:：]\s*([a-fA-F0-9]{32})/.exec(body);
  if (md5) {
    runtimeLogger.info("Update", `[resolveChecksum] body md5=${md5[1]}`);
    return { algorithm: "md5", value: md5[1].toLowerCase() };
  }
  const sha = /SHA-?256\s*[:：]\s*([a-fA-F0-9]{64})/i.exec(body);
  if (sha) {
    runtimeLogger.info("Update", `[resolveChecksum] body sha256=${sha[1]}`);
    return { algorithm: "sha256", value: sha[1].toLowerCase() };
  }
  return null;
}

export async function checkUpdate(force = false): Promise<CheckResult> {
  runtimeLogger.info("Update", `[checkUpdate] start, force=${String(force)}`);

  const localVersion = getLocalVersion();
  runtimeLogger.info("Update", `[checkUpdate] local version=${localVersion}`);

  if (!force) {
    const cachedCheck = await getCachedCheck();
    if (cachedCheck && Date.now() - cachedCheck.checkedAt < CHECK_TTL_MS) {
      runtimeLogger.info("Update", "[checkUpdate] hit TTL cache");
      return cachedCheck.result;
    }
  }

  let release: GiteeRelease;
  try {
    const resp = await fetch(RELEASES_URL);
    if (!resp.ok) {
      runtimeLogger.error(
        "Update",
        `[checkUpdate] Gitee API status=${String(resp.status)}`,
      );
      if (resp.status === 403) {
        const cachedCheck = await getCachedCheck();
        if (cachedCheck) {
          runtimeLogger.warn(
            "Update",
            "[checkUpdate] rate limited, use stale cache",
          );
          return cachedCheck.result;
        }
      }
      throw new Error(`服务器返回 ${String(resp.status)}`);
    }
    release = (await resp.json()) as GiteeRelease;
  } catch (err) {
    runtimeLogger.error("Update", "[checkUpdate] fetch failed", err);
    const cachedCheck = await getCachedCheck();
    if (cachedCheck) {
      runtimeLogger.warn(
        "Update",
        "[checkUpdate] network error, use stale cache",
      );
      return cachedCheck.result;
    }
    throw err;
  }

  const remoteRaw = release.tag_name;
  const remoteVersion = normalizeVersion(remoteRaw);
  const localNorm = normalizeVersion(localVersion);

  runtimeLogger.info(
    "Update",
    `[checkUpdate] compare: local=${localNorm} remote=${remoteVersion}`,
  );

  if (versionToCode(remoteVersion) <= versionToCode(localNorm)) {
    runtimeLogger.info("Update", "[checkUpdate] already latest");
    const cached = await getCachedApk();
    if (cached) {
      runtimeLogger.info("Update", "[checkUpdate] cleaning stale cached apk");
      await cleanupFiles();
    }
    const result: CheckResult = { hasUpdate: false };
    await setCachedCheck(result);
    return result;
  }

  const zipAsset = release.assets.find(
    (a) => a.name.endsWith(".zip") && !a.name.includes("archive"),
  );
  const apkAsset = release.assets.find((a) => a.name.endsWith(".apk"));
  const downloadAsset = zipAsset ?? apkAsset;

  if (!downloadAsset) {
    runtimeLogger.error("Update", "[checkUpdate] no download asset found");
    throw new Error("未找到下载文件");
  }

  const cached = await getCachedApk();
  if (cached?.version === remoteVersion) {
    const cachedFile = new FileSystem.File(cached.apkPath);
    if (cachedFile.exists && cachedFile.size > 0) {
      runtimeLogger.info(
        "Update",
        `[checkUpdate] cache hit for version ${remoteVersion}`,
      );
      const result: CheckResult = {
        hasUpdate: true,
        name: release.name,
        body: release.body,
        remoteVersion,
        isCached: true,
      };
      await setCachedCheck(result);
      return result;
    }
    runtimeLogger.warn("Update", "[checkUpdate] cache file missing, cleaning");
    await cleanupFiles();
  }

  // 解析下载包的预期校验值与大小（失败仅降级为不校验，不阻断更新）
  let checksum: UpdateChecksum | null = null;
  try {
    checksum = await resolveChecksum(release, downloadAsset);
  } catch (err) {
    runtimeLogger.warn("Update", "[checkUpdate] resolveChecksum failed", err);
  }
  const expectedSize =
    downloadAsset.size && downloadAsset.size > 0 ? downloadAsset.size : undefined;

  runtimeLogger.info(
    "Update",
    `[checkUpdate] new version available: ${remoteVersion}`,
  );
  const result: CheckResult = {
    hasUpdate: true,
    name: release.name,
    body: release.body,
    downloadUrl: downloadAsset.browser_download_url,
    remoteVersion,
    isCached: false,
    checksum: checksum ?? undefined,
    expectedSize,
  };
  await setCachedCheck(result);
  return result;
}

let currentDownloadTask: FileSystem.DownloadTask | null = null;

export function cancelDownload(): void {
  if (currentDownloadTask) {
    try {
      currentDownloadTask.cancel();
    } catch {
      // ignore
    }
    currentDownloadTask = null;
  }
}

/** 对下载产物做大小与哈希完整性校验，失败抛 UpdateChecksumError */
async function verifyDownloadedFile(
  file: FileSystem.File,
  meta: DownloadMeta,
  serverSize: number,
): Promise<void> {
  const expectedSize = meta.expectedSize ?? serverSize;
  const actualSize = file.size;

  if (expectedSize && expectedSize > 0 && actualSize !== expectedSize) {
    runtimeLogger.error(
      "Update",
      `[verifyDownloadedFile] size mismatch: expected=${String(expectedSize)} actual=${String(actualSize)}`,
    );
    throw new UpdateChecksumError(
      `下载文件大小不一致（期望 ${String(expectedSize)}，实际 ${String(actualSize)}）`,
    );
  }

  if (!meta.checksum) {
    runtimeLogger.warn(
      "Update",
      "[verifyDownloadedFile] no checksum provided, skip hash check",
    );
    return;
  }

  let actualHash: string;
  if (meta.checksum.algorithm === "md5") {
    actualHash = fileMd5Hex(file);
  } else {
    actualHash = await fileSha256Hex(file);
  }

  if (actualHash !== meta.checksum.value.toLowerCase()) {
    runtimeLogger.error(
      "Update",
      `[verifyDownloadedFile] ${meta.checksum.algorithm} mismatch: expected=${meta.checksum.value} actual=${actualHash}`,
    );
    throw new UpdateChecksumError(
      `安装包 ${meta.checksum.algorithm.toUpperCase()} 校验失败，文件可能已损坏`,
    );
  }

  runtimeLogger.info(
    "Update",
    `[verifyDownloadedFile] ${meta.checksum.algorithm} ok`,
  );
}

export async function downloadUpdate(
  url: string,
  onProgress: (percent: number, statusText: string) => void,
  meta: DownloadMeta = {},
): Promise<string> {
  runtimeLogger.info("Update", "[downloadUpdate] start");

  let lastError: unknown = null;

  for (let attempt = 1; attempt <= MAX_DOWNLOAD_ATTEMPTS; attempt++) {
    // 每次尝试前清空旧目录，保证从零开始（避免遗留部分下载文件）
    if (getUpdateDir().exists) {
      try {
        getUpdateDir().delete();
      } catch {
        // ignore
      }
    }
    ensureDir(getUpdateDir());

    onProgress(0, attempt > 1 ? "校验失败，正在重新下载..." : "准备下载...");

    // 记录服务器返回的 Content-Length，作为下载完成后的预期大小
    let serverSize = 0;

    const task = FileSystem.File.createDownloadTask(url, getDlFile(), {
      onProgress: ({ bytesWritten, totalBytes }) => {
        if (totalBytes > 0) {
          serverSize = totalBytes;
          const pct = Math.round((bytesWritten / totalBytes) * 100);
          if (pct >= 100) {
            onProgress(100, "下载完成");
          } else if (pct > 0) {
            onProgress(pct, `下载中 ${String(pct)}%`);
          }
        }
      },
    });

    currentDownloadTask = task;

    try {
      const result = await task.downloadAsync();
      currentDownloadTask = null;
      if (!result) {
        throw new Error("下载被取消");
      }
      runtimeLogger.info(
        "Update",
        `[downloadUpdate] attempt ${String(attempt)} done, size=${String(getDlFile().size)}`,
      );

      await verifyDownloadedFile(getDlFile(), meta, serverSize);
      return result.uri;
    } catch (err) {
      currentDownloadTask = null;
      // 校验失败（文件损坏）→ 自动重试一次；其余错误直接抛出
      if (err instanceof UpdateChecksumError && attempt < MAX_DOWNLOAD_ATTEMPTS) {
        lastError = err;
        runtimeLogger.warn(
          "Update",
          `[downloadUpdate] checksum failed, retry attempt ${String(attempt + 1)}`,
        );
        continue;
      }
      runtimeLogger.error("Update", "[downloadUpdate] failed", err);
      throw err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("下载失败，请重试");
}

/**
 * 校验 APK 文件结构：读取文件末尾 EOCD（End of Central Directory）魔数，
 * 快速识别截断/损坏的安装包，避免调起系统安装器后才报「安装包损坏」。
 */
function verifyApkStructure(file: FileSystem.File): void {
  try {
    const handle = file.open(FileSystem.FileMode.ReadOnly);
    try {
      const size = handle.size ?? 0;
      if (size < 22) {
        throw new Error(`APK too small: ${String(size)}`);
      }
      handle.offset = size - 22;
      const tail = handle.readBytes(22);
      if (tail.length < 22) {
        throw new Error("read EOCD failed");
      }
      const magic =
        (tail[0] | (tail[1] << 8) | (tail[2] << 16) | (tail[3] << 24)) >>> 0;
      if (magic !== 0x06054b50) {
        throw new Error(`EOCD magic mismatch: ${magic.toString(16)}`);
      }
    } finally {
      handle.close();
    }
  } catch (err) {
    runtimeLogger.error("Update", "[verifyApkStructure] failed", err);
    throw new UpdatePackageError("安装包文件已损坏，请重新下载");
  }
}

/**
 * 计算文件 MD5；失败时返回空字符串（调用方降级为不记录哈希，不阻断流程）
 */
function tryMd5(file: FileSystem.File): string {
  try {
    return fileMd5Hex(file);
  } catch (err) {
    runtimeLogger.warn("Update", "[tryMd5] failed", err);
    return "";
  }
}

/**
 * 清洗 zip 条目名，返回安全的路径分段；无法安全解析时返回 null。
 * - 拒绝绝对路径（/ 开头、盘符开头）
 * - 拒绝路径穿越（含 `..` 分段）
 * - 统一 \ 分隔符为 /
 */
function sanitizeEntryParts(name: string): string[] | null {
  const normalized = name.replace(/\\/g, "/");
  if (normalized.startsWith("/") || /^[a-zA-Z]:/.test(normalized)) {
    return null;
  }
  const parts = normalized.split("/").filter((p) => p.length > 0 && p !== ".");
  if (parts.length === 0 || parts.some((p) => p === "..")) {
    return null;
  }
  return parts;
}

export async function extractApkIfNeeded(
  downloadedPath: string,
): Promise<ExtractResult> {
  // 直接下载 APK（非 zip）的情况：校验结构与哈希后直接使用
  if (downloadedPath.toLowerCase().endsWith(".apk")) {
    runtimeLogger.info(
      "Update",
      "[extractApkIfNeeded] already APK, skip extract",
    );
    const apkFile = new FileSystem.File(downloadedPath);
    verifyApkStructure(apkFile);
    const size = apkFile.size;
    if (size < MIN_APK_SIZE) {
      throw new UpdatePackageError("APK 文件损坏，请重新下载");
    }
    return { apkPath: downloadedPath, md5: tryMd5(apkFile), size };
  }

  runtimeLogger.info("Update", "[extractApkIfNeeded] extracting zip");

  const fflate = await import("fflate");

  const zipFileObj = new FileSystem.File(downloadedPath);
  const bytes = zipFileObj.bytesSync();

  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = fflate.unzipSync(bytes);
  } catch (err) {
    runtimeLogger.error("Update", "[extractApkIfNeeded] unzip failed", err);
    throw new UpdatePackageError("压缩包已损坏，请重新下载");
  }

  ensureDir(getExtractDir());

  let apkPath = "";
  let apkSize = 0;
  let extractedCount = 0;
  let extractedBytes = 0;
  const MAX_EXTRACTED_BYTES = 1024 * 1024 * 1024; // 总解压上限 1GB，防御 zip 炸弹

  for (const [filename, data] of Object.entries(unzipped)) {
    // 跳过目录条目与 macOS 元数据目录
    if (filename.endsWith("/") && data.length === 0) continue;
    if (filename.startsWith("__MACOSX/")) continue;

    const parts = sanitizeEntryParts(filename);
    if (!parts) {
      runtimeLogger.warn(
        "Update",
        `[extractApkIfNeeded] skip unsafe entry: ${filename}`,
      );
      continue;
    }

    extractedCount++;
    extractedBytes += data.length;
    if (extractedCount > 512 || extractedBytes > MAX_EXTRACTED_BYTES) {
      throw new UpdatePackageError("压缩包内容异常，请重新下载");
    }

    // 逐级创建父目录（新 API 的 File 构造器不接受含 / 的路径分段）
    let parent: FileSystem.Directory = getExtractDir();
    for (const seg of parts.slice(0, -1)) {
      parent = new FileSystem.Directory(parent, seg);
      ensureDir(parent);
    }
    const file = new FileSystem.File(parent, parts[parts.length - 1]);
    file.write(data);

    if (filename.toLowerCase().endsWith(".apk")) {
      const writtenFile = new FileSystem.File(file.uri);
      const writtenSize = writtenFile.size;
      // 优先选择 release 版本；同类型取更大的包
      const isRelease = filename.toLowerCase().includes("release");
      const prevIsRelease = apkPath.toLowerCase().includes("release");
      if (!apkPath || (isRelease && !prevIsRelease) ||
          (isRelease === prevIsRelease && writtenSize > apkSize)) {
        apkPath = file.uri;
        apkSize = writtenSize;
      }
      runtimeLogger.info(
        "Update",
        `[extractApkIfNeeded] APK candidate: ${filename} (${String(writtenSize)} bytes)`,
      );
    }
  }

  if (!apkPath) {
    runtimeLogger.error("Update", "[extractApkIfNeeded] no APK found in zip");
    throw new UpdatePackageError("压缩包中未找到安装包");
  }

  if (apkSize < MIN_APK_SIZE) {
    runtimeLogger.error(
      "Update",
      `[extractApkIfNeeded] APK too small: ${String(apkSize)} bytes`,
    );
    throw new UpdatePackageError("APK 文件损坏，请重新下载");
  }

  // 解压产物结构校验（EOCD）+ 哈希记录（供缓存二次校验）
  const apkFile = new FileSystem.File(apkPath);
  verifyApkStructure(apkFile);
  const md5 = tryMd5(apkFile);
  runtimeLogger.info(
    "Update",
    `[extractApkIfNeeded] APK ok: ${apkPath} (${String(apkSize)} bytes, md5=${md5})`,
  );

  return { apkPath, md5, size: apkSize };
}

async function getContentUri(apkPath: string): Promise<string> {
  try {
    const apkFile = new FileSystem.File(apkPath);
    const directUri = apkFile.contentUri;
    if (directUri.startsWith("content://")) {
      runtimeLogger.info(
        "Update",
        `[getContentUri] new API success: ${directUri}`,
      );
      return directUri;
    }
  } catch (err) {
    runtimeLogger.warn(
      "Update",
      "[getContentUri] new API failed, try legacy",
      err,
    );
  }

  try {
    const legacy = await import("expo-file-system/legacy");
    const legacyUri = await legacy.getContentUriAsync(apkPath);
    if (legacyUri) {
      runtimeLogger.info(
        "Update",
        `[getContentUri] legacy API success: ${legacyUri}`,
      );
      return legacyUri;
    }
  } catch (err) {
    runtimeLogger.error(
      "Update",
      "[getContentUri] legacy API also failed",
      err,
    );
  }

  throw new Error("无法获取文件访问 URI，请检查应用配置");
}

export async function installApk(apkPath: string): Promise<void> {
  if (Platform.OS !== "android") {
    throw new Error("仅支持 Android");
  }

  runtimeLogger.info("Update", "[installApk] start");

  const apkFile = new FileSystem.File(apkPath);
  if (!apkFile.exists) {
    runtimeLogger.error("Update", "[installApk] APK file not found");
    throw new UpdatePackageError("APK 文件不存在，请重新下载");
  }

  const fileSize = apkFile.size;
  if (fileSize < MIN_APK_SIZE) {
    runtimeLogger.error(
      "Update",
      `[installApk] APK too small: ${String(fileSize)} bytes`,
    );
    throw new UpdatePackageError("APK 文件损坏，请重新下载");
  }

  // 结构校验：文件末尾 EOCD 魔数不匹配时提前拦截，
  // 避免调起系统安装器后才显示「安装包损坏」
  verifyApkStructure(apkFile);

  // 签名一致性校验：已安装版本签名与升级包不一致时，覆盖安装必然失败
  //（Android 报「已安装了签名冲突的应用」），提前拦截并给出引导
  try {
    const result = await verifySignature(apkPath);
    if (result.matched === false) {
      runtimeLogger.error(
        "Update",
        `[installApk] signature mismatch: installed=${String(result.installedSig)} apk=${result.apkSig?.fingerprint ?? "unknown"}`,
      );
      throw new SignatureMismatchError(
        "签名不一致：新版本与已安装版本的签名不同，无法覆盖安装。请卸载旧版本后重试，或将旧版本升级到兼容的新版本。",
        result.apkSig?.isDebug ?? false,
      );
    }
    if (!result.apkSig) {
      // 原生 + JS 两种方式都无法解析出签名 → 安装包几乎可以确定已损坏，
      // 直接阻断并提示重新下载，而不是把坏包交给系统安装器
      runtimeLogger.error(
        "Update",
        "[installApk] APK signature unparseable, block install",
      );
      throw new UpdatePackageError(
        "安装包校验失败：无法读取应用签名，文件可能已损坏，请重新下载",
      );
    }
    // 签名一致或首次使用本机制（无参考签名）：记录本次 APK 签名作为后续参考。
    // 校验被跳过（有参考签名但无法解析）时不再写入，避免污染参考值。
    if (result.matched === true || result.installedSig === null) {
      await recordApkSignature(apkPath);
    }
  } catch (err) {
    if (err instanceof SignatureMismatchError) throw err;
    if (err instanceof UpdatePackageError) throw err;
    // 解析失败等非阻塞问题：不阻断安装，仅记录日志
    runtimeLogger.warn("Update", "[installApk] signature check skipped", err);
  }

  const contentUri = await getContentUri(apkPath);
  runtimeLogger.info("Update", `[installApk] contentUri=${contentUri}`);

  // 调起安装器前最后确认文件未被外部进程修改/删除
  const finalFile = new FileSystem.File(apkPath);
  if (!finalFile.exists || finalFile.size !== fileSize) {
    runtimeLogger.error(
      "Update",
      "[installApk] APK changed before launch, abort",
    );
    throw new UpdatePackageError("安装包文件已被修改，请重新下载");
  }

  const FLAG_GRANT_READ_URI_PERMISSION = 1;
  const FLAG_ACTIVITY_NEW_TASK = 268435456;
  const FLAG_GRANT_PERSISTABLE_URI_PERMISSION = 64;

  // 注意：不能 await startActivityAsync，因为安装器会替换 App 进程，
  // 导致 startActivityForResult 永远收不到结果，Promise 会永久挂起。
  // 所以这里用 fire-and-forget 方式调起安装器。
  runtimeLogger.info(
    "Update",
    `[installApk] launching installer with flags: ${FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK | FLAG_GRANT_PERSISTABLE_URI_PERMISSION}`,
  );

  IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
    data: contentUri,
    type: "application/vnd.android.package-archive",
    flags:
      FLAG_GRANT_READ_URI_PERMISSION |
      FLAG_ACTIVITY_NEW_TASK |
      FLAG_GRANT_PERSISTABLE_URI_PERMISSION,
    extra: {
      "android.intent.extra.NOT_UNKNOWN_SOURCE": true,
    },
  })
    .then((result) => {
      runtimeLogger.info(
        "Update",
        `[installApk] startActivityAsync completed: ${JSON.stringify(result)}`,
      );
    })
    .catch((err) => {
      // 安装器启动失败（用户拒绝、安装器崩溃等）才进入这里。
      // 注意：只记录日志，不清理 APK —— 若此时安装器已开始读取文件，
      // 删除会导致安装中途失败并显示「安装包损坏」。
      runtimeLogger.error("Update", "[installApk] installer error", err);
    });

  // 无论用户是否真正完成安装，我们都立即返回
  //（用户可能在安装界面取消，或安装后 App 被重启）
  runtimeLogger.info("Update", "[installApk] installer launched");
}

export async function openInstallPermissionSettings(): Promise<void> {
  if (Platform.OS !== "android") return;

  const packageName = getPackageName();

  try {
    await IntentLauncher.startActivityAsync(
      "android.settings.MANAGE_UNKNOWN_APP_SOURCES",
      { data: `package:${packageName}` },
    );
    runtimeLogger.info("Update", "[openInstallPermissionSettings] opened");
  } catch {
    runtimeLogger.warn(
      "Update",
      "[openInstallPermissionSettings] MANAGE_UNKNOWN_APP_SOURCES failed, try app details",
    );
    try {
      await IntentLauncher.startActivityAsync(
        "android.settings.APPLICATION_DETAILS_SETTINGS",
        { data: `package:${packageName}` },
      );
    } catch (err) {
      runtimeLogger.error(
        "Update",
        "[openInstallPermissionSettings] both failed",
        err,
      );
      throw new Error("请手动前往设置 → 应用 → 允许安装未知应用", {
        cause: err,
      });
    }
  }
}

export async function cacheApk(
  apkPath: string,
  version: string,
  md5?: string,
): Promise<void> {
  if (!version || !apkPath) return;

  try {
    const file = new FileSystem.File(apkPath);
    const info: CachedApkInfo = {
      version,
      apkPath,
      size: file.size,
      md5,
    };
    await AsyncStorage.setItem(CACHED_APK_KEY, JSON.stringify(info));
    runtimeLogger.info(
      "Update",
      `[cacheApk] cached version=${version} path=${apkPath} md5=${md5 ?? "unknown"}`,
    );
  } catch (err) {
    runtimeLogger.warn("Update", "[cacheApk] failed", err);
  }
}

async function getCachedApk(): Promise<CachedApkInfo | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHED_APK_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as CachedApkInfo;

    const file = new FileSystem.File(data.apkPath);
    if (!file.exists || file.size === 0) {
      await AsyncStorage.removeItem(CACHED_APK_KEY);
      return null;
    }

    // 有哈希记录时做二次校验：文件被系统清理/重写后即时发现
    if (data.md5) {
      try {
        const actual = fileMd5Hex(file);
        if (actual !== data.md5.toLowerCase()) {
          runtimeLogger.warn(
            "Update",
            `[getCachedApk] cached APK md5 mismatch, expected=${data.md5} actual=${actual}`,
          );
          await AsyncStorage.removeItem(CACHED_APK_KEY);
          return null;
        }
      } catch (err) {
        runtimeLogger.warn("Update", "[getCachedApk] md5 verify failed", err);
      }
    }
    return data;
  } catch {
    return null;
  }
}

export async function getCachedApkPath(): Promise<string | null> {
  const cached = await getCachedApk();
  return cached?.apkPath ?? null;
}

export async function cleanupFiles(): Promise<void> {
  try {
    if (getUpdateDir().exists) {
      getUpdateDir().delete();
    }
    await AsyncStorage.removeItem(CACHED_APK_KEY);
    await AsyncStorage.removeItem(CHECK_CACHE_KEY);
    runtimeLogger.info("Update", "[cleanupFiles] done");
  } catch (err) {
    runtimeLogger.warn("Update", "[cleanupFiles] failed", err);
  }
}

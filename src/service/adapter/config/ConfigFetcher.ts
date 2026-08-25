/**
 * 可配置请求引擎 — 配置获取器（远程配置热更新）。
 * 流程：请求 manifest → semver 版本比较 → 下载学校配置 JSON → SHA256 校验 → ConfigManager 注册 → 缓存失效。
 * 失败时保留旧配置并写审计日志（安全回退）。
 */
import { configManager } from "@/service/adapter/config/ConfigManager";
import { validateSchoolConfig } from "@/config/schemas/validate";
import { compareSemVer, sameMajorVersion } from "@/service/adapter/config/semver";
import { runtimeLogger } from "@/utils/runtimeLogger";
import type { ConfigManifest, ManifestEntry, SchoolConfig } from "@/config/schemas/types";
import { sha256Hex } from "@/utils/common/crypto";

/** 配置源类型：官方远程仓库（带验签）或用户自定义源 */
export interface ConfigFetcherOptions {
  /** manifest 的 baseUrl（形如 https://example.com/config），可选 */
  manifestBaseUrl?: string;
  /** 是否启用 ETag 304 短路（默认开启） */
  useEtag?: boolean;
  /** 下载超时（ms，默认 10s） */
  timeoutMs?: number;
}

export interface ConfigFetchResult {
  /** 是否有更新被应用 */
  updated: boolean;
  schoolId: string;
  version?: string;
}

const DEFAULT_TIMEOUT = 10_000;

/** 内置 manifest（本地初始版本，作为远程更新的基线） */
import manifest from "@/config/schemas/manifest.json";

export class ConfigFetcher {
  private readonly options: Required<ConfigFetcherOptions>;
  private etagByUrl = new Map<string, string>();

  constructor(options: ConfigFetcherOptions = {}) {
    this.options = {
      manifestBaseUrl: options.manifestBaseUrl ?? "",
      useEtag: options.useEtag ?? true,
      timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT,
    };
  }

  /** 从远程仓库拉取配置并热替换；无远程源时返回 false。 */
  async checkForUpdates(): Promise<ConfigFetchResult[]> {
    const base = this.options.manifestBaseUrl;
    if (!base) return [];

    const results: ConfigFetchResult[] = [];
    let remoteManifest: ConfigManifest;
    try {
      remoteManifest = await this.fetchManifest(base);
    } catch (error) {
      runtimeLogger.warn("ConfigFetcher", "拉取配置清单失败，保留本地配置", error);
      return [];
    }

    for (const entry of remoteManifest.entries) {
      try {
        const result = await this.applyEntry(base, entry);
        if (result) results.push(result);
      } catch (error) {
        // 单学校失败不影响其他学校
        runtimeLogger.warn("ConfigFetcher", `更新学校 ${entry.schoolId} 配置失败`, error);
      }
    }
    return results;
  }

  /** 应用单个清单项：版本比较 → 下载 → 验签 → 注册 → 缓存失效。 */
  private async applyEntry(
    base: string,
    entry: ManifestEntry,
  ): Promise<ConfigFetchResult | null> {
    const currentVersion = configManager.getConfigVersion(entry.schoolId);
    if (currentVersion && compareSemVer(entry.version, currentVersion) <= 0) {
      return null; // 远程不高于本地，跳过
    }

    // schemaVersion 主版本不兼容时拒绝加载（提示升级 App）
    const remoteSchema = await this.peekSchema(base, entry);
    const localConfig = configManager.get(entry.schoolId);
    if (
      localConfig &&
      !sameMajorVersion(remoteSchema.schemaVersion, localConfig.schemaVersion)
    ) {
      runtimeLogger.warn(
        "ConfigFetcher",
        `学校 ${entry.schoolId} 远程配置 schema 主版本不兼容，拒绝加载`,
      );
      return null;
    }

    const configJson = await this.downloadConfig(base, entry);
    const schoolConfig = validateSchoolConfig(configJson);

    // SHA256 校验（manifest 声明哈希时）
    if (entry.sha256) {
      const actual = sha256Hex(JSON.stringify(configJson));
      if (actual.toLowerCase() !== entry.sha256.toLowerCase()) {
        throw new Error(`配置 SHA256 校验失败（${entry.schoolId}）`);
      }
    }

    configManager.register(schoolConfig, entry.version);
    runtimeLogger.info(
      "ConfigFetcher",
      `学校 ${entry.schoolId} 配置更新至 ${entry.version}`,
    );

    // 若更新的正是当前激活学校，失效其全部缓存
    if (configManager.getActiveSchoolId() === entry.schoolId) {
      await this.invalidateSchoolCache(entry.schoolId);
    }
    return { updated: true, schoolId: entry.schoolId, version: entry.version };
  }

  /** 拉取远程 manifest（带 ETag 304 短路）。 */
  private async fetchManifest(base: string): Promise<ConfigManifest> {
    const url = `${base}/manifest.json`;
    const etag = this.options.useEtag ? this.etagByUrl.get(url) : undefined;

    const response = await fetchJsonWithEtag(url, {
      etag,
      timeoutMs: this.options.timeoutMs,
    });

    if (response.notModified) {
      // 304：复用本地 manifest（内置于 App）
      return manifest;
    }
    if (response.etag) this.etagByUrl.set(url, response.etag);

    const parsed = response.json as ConfigManifest | null;
    if (!parsed || !Array.isArray(parsed.entries)) {
      throw new Error("manifest 格式异常");
    }
    return parsed;
  }

  /** 轻量探测：仅读取配置的 schemaVersion（避免重复下载）。 */
  private async peekSchema(
    base: string,
    entry: ManifestEntry,
  ): Promise<Pick<SchoolConfig, "schemaVersion">> {
    const url = `${base}/${entry.configPath}`;
    const response = await fetchJsonWithEtag(url, { timeoutMs: this.options.timeoutMs });
    const schemaVersion = (response.json as { schemaVersion?: unknown } | null)?.schemaVersion;
    if (typeof schemaVersion !== "string") {
      throw new Error("远程配置缺少 schemaVersion");
    }
    return { schemaVersion };
  }

  /** 下载并解析学校配置 JSON。 */
  private async downloadConfig(base: string, entry: ManifestEntry): Promise<SchoolConfig> {
    const url = `${base}/${entry.configPath}`;
    const response = await fetchJsonWithEtag(url, { timeoutMs: this.options.timeoutMs });
    return response.json as SchoolConfig;
  }

  /** 失效某学校全部缓存（复用 CacheDirector 前缀清理）。 */
  private async invalidateSchoolCache(schoolId: string): Promise<void> {
    const cacheManager = (await import("@/utils/cache")).default;
    await cacheManager.removeByPrefix(`${schoolId}:`);
  }
}

interface EtagResponse {
  json: unknown;
  etag?: string;
  notModified: boolean;
}

/** 带 ETag 的 JSON 拉取（使用全局 fetch，兼容 RN/Web）。 */
async function fetchJsonWithEtag(
  url: string,
  opts: { etag?: string; timeoutMs: number },
): Promise<EtagResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs);
  try {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (opts.etag) headers["If-None-Match"] = opts.etag;

    const response = await fetch(url, { headers, signal: controller.signal });
    if (response.status === 304) {
      return { json: null, notModified: true };
    }
    if (!response.ok) {
      throw new Error(`HTTP ${String(response.status)}`);
    }
    const etag = response.headers.get("etag") ?? undefined;
    const text = await response.text();
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error("响应不是合法 JSON");
    }
    return { json, etag, notModified: false };
  } finally {
    clearTimeout(timer);
  }
}

export const configFetcher = new ConfigFetcher();

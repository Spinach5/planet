/**
 * 可配置请求引擎 — 配置源管理器（P5 新增）。
 * 管理多个配置源（ConfigSource）的增删改查、激活与下载。
 * 默认不加载任何配置——用户手动导入（URL / 本地文件）并激活后才生效。
 * 持久化：AsyncStorage，键 `config_sources`（列表）与 `active_source_id`（激活源）。
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { configManager } from "@/service/adapter/config/ConfigManager";
import { validateSchoolConfig } from "@/config/schemas/validate";
import { runtimeLogger } from "@/utils/runtimeLogger";
import type { ConfigSource, SchoolConfig } from "@/config/schemas/types";
import { sha256Hex } from "@/utils/common/crypto";

const STORAGE_KEY_SOURCES = "config_sources";
const STORAGE_KEY_ACTIVE = "active_source_id";

const DEFAULT_TIMEOUT = 10_000;

/** URL 白名单校验：仅 HTTPS，禁止 file:// 与 localhost。 */
export function isAllowedConfigUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname;
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.endsWith(".localhost")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export class ConfigSourceManager {
  private sources: ConfigSource[] = [];
  private loaded = false;

  /** 从 AsyncStorage 加载配置源列表；默认空列表（不内置任何配置）。 */
  async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY_SOURCES);
      this.sources = raw ? (JSON.parse(raw) as ConfigSource[]) : [];
    } catch {
      this.sources = [];
    }
    this.loaded = true;
  }

  private async persist(): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEY_SOURCES, JSON.stringify(this.sources));
  }

  async listSources(): Promise<ConfigSource[]> {
    await this.ensureLoaded();
    return [...this.sources];
  }

  async addSource(
    input: Omit<ConfigSource, "id" | "isBuiltIn">,
  ): Promise<ConfigSource> {
    await this.ensureLoaded();
    if (!isAllowedConfigUrl(input.url)) {
      throw new Error("仅支持 HTTPS 配置源地址（不允许本地地址）");
    }
    // 先下载校验，成功后才落库（配置内容一并保存，激活时无需再联网）
    const schoolConfig = await this.downloadSchoolConfig(input.url);
    const version = input.version || schoolConfig.schemaVersion;
    const source: ConfigSource = {
      ...input,
      version,
      id: `custom-${Date.now().toString(36)}`,
      enabled: true,
      lastUpdatedAt: new Date().toISOString(),
      schoolConfig,
    };
    this.sources.push(source);
    await this.persist();
    return source;
  }

  async updateSource(id: string, patch: Partial<ConfigSource>): Promise<void> {
    await this.ensureLoaded();
    const source = this.sources.find((s) => s.id === id);
    if (!source) throw new Error("配置源不存在");

    Object.assign(source, patch);
    // URL 变更时重新下载以同步配置内容与版本
    if (patch.url && patch.url !== source.url) {
      if (!isAllowedConfigUrl(patch.url)) {
        throw new Error("仅支持 HTTPS 配置源地址（不允许本地地址）");
      }
      const schoolConfig = await this.downloadSchoolConfig(patch.url);
      source.schoolConfig = schoolConfig;
      source.version = schoolConfig.schemaVersion;
      source.lastUpdatedAt = new Date().toISOString();
    }
    await this.persist();
  }

  async removeSource(id: string): Promise<void> {
    await this.ensureLoaded();
    const source = this.sources.find((s) => s.id === id);
    if (!source) throw new Error("配置源不存在");

    this.sources = this.sources.filter((s) => s.id !== id);
    await this.persist();

    // 若删除的是当前激活源，回到未激活状态
    const activeId = await AsyncStorage.getItem(STORAGE_KEY_ACTIVE);
    if (activeId === id) {
      await AsyncStorage.removeItem(STORAGE_KEY_ACTIVE);
      configManager.resetActive();
    }
  }

  async activateSource(id: string): Promise<void> {
    await this.ensureLoaded();
    const source = this.sources.find((s) => s.id === id);
    if (!source) throw new Error("配置源不存在");

    // 本地导入的源直接使用已保存的配置；URL 源优先用已保存配置，缺失时下载
    const schoolConfig =
      source.schoolConfig ?? (await this.downloadSchoolConfig(source.url));
    configManager.register(schoolConfig, source.version);
    configManager.switchSchool(schoolConfig.schoolId);

    await AsyncStorage.setItem(STORAGE_KEY_ACTIVE, id);
    runtimeLogger.info("ConfigSource", `激活配置源: ${source.name}`);
  }

  async getActiveSource(): Promise<ConfigSource | undefined> {
    await this.ensureLoaded();
    const activeId = await AsyncStorage.getItem(STORAGE_KEY_ACTIVE);
    if (!activeId) return undefined;
    return this.sources.find((s) => s.id === activeId);
  }

  /** 读取当前激活的配置源 id（未激活返回 undefined）。 */
  async getActiveSourceId(): Promise<string | undefined> {
    await this.ensureLoaded();
    const activeId = await AsyncStorage.getItem(STORAGE_KEY_ACTIVE);
    return activeId ?? undefined;
  }

  /** 重新下载某配置源的最新配置（更新版本号）。 */
  async refreshSource(id: string): Promise<ConfigSource> {
    await this.ensureLoaded();
    const source = this.sources.find((s) => s.id === id);
    if (!source) throw new Error("配置源不存在");

    const schoolConfig = await this.downloadSchoolConfig(source.url);
    source.schoolConfig = schoolConfig;
    source.version = schoolConfig.schemaVersion;
    source.lastUpdatedAt = new Date().toISOString();
    await this.persist();
    return { ...source };
  }

  /** 下载并校验远程配置（HTTPS + JSON + 运行时校验）。 */
  async downloadSchoolConfig(url: string): Promise<SchoolConfig> {
    if (!isAllowedConfigUrl(url)) {
      throw new Error("仅支持 HTTPS 配置源地址（不允许本地地址）");
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT);
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`下载配置失败：HTTP ${String(response.status)}`);
      }
      const text = await response.text();
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error("配置文件不是合法 JSON");
      }
      return validateSchoolConfig(json);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error("下载配置超时（10 秒）", { cause: error });
      }
      throw new Error("下载配置失败", { cause: error });
    } finally {
      clearTimeout(timer);
    }
  }

  /** 导入本地配置文件（配置源描述 或 完整 SchoolConfig），返回新建的配置源。 */
  async importLocalConfig(
    fileContent: string,
    fileName?: string,
  ): Promise<ConfigSource> {
    let json: unknown;
    try {
      json = JSON.parse(fileContent);
    } catch {
      throw new Error("文件不是合法 JSON");
    }
    const obj = json as Record<string, unknown>;

    // 完整 SchoolConfig：含 schoolId / endpoints
    if (typeof obj.schoolId === "string" && Array.isArray(obj.endpoints)) {
      const schoolConfig = validateSchoolConfig(obj);
      const source: ConfigSource = {
        id: `local-${Date.now().toString(36)}`,
        name: fileName ?? schoolConfig.name,
        url: "", // 本地导入无远程地址
        version: schoolConfig.schemaVersion,
        enabled: true,
        lastUpdatedAt: new Date().toISOString(),
        description: "本地导入配置",
        schoolConfig,
      };
      await this.ensureLoaded();
      this.sources.push(source);
      await this.persist();
      return source;
    }

    // 配置源描述：{ name, url, version }
    if (typeof obj.url === "string") {
      return this.addSource({
        name: typeof obj.name === "string" ? obj.name : obj.url,
        url: obj.url,
        version: typeof obj.version === "string" ? obj.version : "",
        enabled: true,
        description:
          typeof obj.description === "string" ? obj.description : undefined,
      });
    }

    throw new Error("无法识别的配置文件格式（应为学校配置或配置源描述）");
  }

  /** 计算本地导入配置的 SHA256（供 UI 展示，用户可自行核对）。 */
  localConfigHash(source: ConfigSource): string | null {
    if (!source.schoolConfig) return null;
    return sha256Hex(JSON.stringify(source.schoolConfig));
  }
}

export const configSourceManager = new ConfigSourceManager();


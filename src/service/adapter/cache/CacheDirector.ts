/**
 * 可配置请求引擎 — 统一缓存编排。
 * 对上层隐藏 CacheManager（AsyncStorage）细节，提供 TTL / keyBuilder / 组失效能力。
 * 底层复用现有 cacheManager 单例，不新写存储实现。
 */
import cacheManager from "@/utils/cache";
import type { CacheDirector } from "../types";
import { ConfigError } from "../errors";

export interface CacheStore {
  getAsync: <T>(key: string) => Promise<T | null>;
  setAsync: (key: string, value: unknown, expireTime?: number | null) => Promise<boolean>;
  removeByPrefix: (prefix: string) => Promise<boolean>;
}

export class CacheDirectorImpl implements CacheDirector {
  constructor(
    private readonly schoolIdProvider: () => string,
    private readonly store: CacheStore = cacheManager,
  ) {}

  /**
   * 构建缓存 key：`schoolId:模板渲染`，避免多学校缓存冲突。
   * 模板占位符 {arg} 由 params 填充。
   */
  buildKey(template: string, params: Record<string, unknown>): string {
    const rendered = template.replace(/\{(\w+)\}/g, (_, name: string) => {
      const value = params[name];
      if (value === undefined || value === null) {
        throw new ConfigError(`缓存 key 模板缺少参数: ${name}`);
      }
      if (typeof value === "object") {
        throw new ConfigError(`缓存 key 模板参数 ${name} 不能是对象`);
      }
      return (value as string | number | boolean).toString();
    });
    return `${this.schoolIdProvider()}:${rendered}`;
  }

  async get<T = unknown>(key: string): Promise<T | null> {
    return this.store.getAsync<T>(key);
  }

  async set(key: string, value: unknown, ttl: number): Promise<void> {
    // ttl <= 0 表示永久缓存（与旧代码 xhid / CourseScores 无 TTL 行为一致）
    await this.store.setAsync(key, value, ttl > 0 ? ttl : null);
  }

  /** 按 group（key 前缀）失效缓存；group 内部自动拼接学校前缀。 */
  async invalidate(group: string): Promise<void> {
    await this.store.removeByPrefix(`${this.schoolIdProvider()}:${group}`);
  }

  /** 清空某学校全部缓存（该校所有 key 均带 schoolId: 前缀）。 */
  async clearBySchool(schoolId: string): Promise<void> {
    await this.store.removeByPrefix(`${schoolId}:`);
  }
}

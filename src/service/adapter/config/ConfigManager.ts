/**
 * 配置注册中心（L4）。
 * 管理多学校 SchoolConfig 的加载、校验、查询、运行时切换与版本。
 * 默认不注册任何配置——配置需经 ConfigSourceManager 手动导入（URL/本地文件）后 register 注入，
 * 并由 switchSchool 激活；未激活任何配置时 getActive() 抛明确错误。
 */
import { validateSchoolConfig } from "@/config/schemas/validate";
import type { SchoolConfig } from "@/config/schemas/types";
import { ConfigError } from "@/service/adapter/errors";

export class ConfigManager {
  private readonly configs = new Map<string, SchoolConfig>();
  private readonly versions = new Map<string, string>();
  private activeSchoolId = "";

  /** 注册学校配置；相同 schoolId 覆盖旧配置。返回被替换的旧配置（如有）。 */
  register(config: SchoolConfig, version?: string): SchoolConfig | undefined {
    const validated = validateSchoolConfig(config);
    const previous = this.configs.get(validated.schoolId);
    this.configs.set(validated.schoolId, validated);
    if (version) this.versions.set(validated.schoolId, version);
    return previous;
  }

  get(schoolId: string): SchoolConfig | undefined {
    return this.configs.get(schoolId);
  }

  /** 当前激活学校配置；未激活任何配置时抛 ConfigError。 */
  getActive(): SchoolConfig {
    const config = this.configs.get(this.activeSchoolId);
    if (!config) {
      throw new ConfigError("尚未配置任何学校，请先导入并激活配置源");
    }
    return config;
  }

  /** 当前激活学校 ID；未激活时为空字符串。 */
  getActiveSchoolId(): string {
    return this.activeSchoolId;
  }

  /** 是否有已激活的配置。 */
  hasActive(): boolean {
    return this.activeSchoolId !== "" && this.configs.has(this.activeSchoolId);
  }

  /** 运行时切换学校；schoolId 必须已注册，否则抛错。 */
  switchSchool(schoolId: string): void {
    if (!this.configs.has(schoolId)) {
      throw new ConfigError(`学校配置不存在: ${schoolId}`);
    }
    this.activeSchoolId = schoolId;
  }

  /** 清除当前激活状态（删除激活配置源时调用），回到未配置状态。 */
  resetActive(): void {
    this.activeSchoolId = "";
  }

  list(): SchoolConfig[] {
    return Array.from(this.configs.values());
  }

  getConfigVersion(schoolId: string): string | undefined {
    return this.versions.get(schoolId);
  }
}

export const configManager = new ConfigManager();

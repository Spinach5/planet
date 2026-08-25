/**
 * 服务门面层（L2）— 配置源管理。
 * 封装 ConfigSourceManager，供「应用配置管理」页面调用。
 */
import { configSourceManager, isAllowedConfigUrl } from "@/service/adapter/config/ConfigSourceManager";
import { configManager } from "@/service/adapter/config/ConfigManager";
import type { ConfigSource, SchoolConfig } from "@/config/schemas/types";

export const ConfigSourceService = {
  listSources: async (): Promise<ConfigSource[]> =>
    configSourceManager.listSources(),

  addSourceByUrl: async (url: string, name?: string): Promise<ConfigSource> =>
    configSourceManager.addSource({
      name: name ?? url,
      url,
      version: "",
      enabled: true,
    }),

  addSourceByFile: async (
    fileContent: string,
    fileName?: string,
  ): Promise<ConfigSource> => configSourceManager.importLocalConfig(fileContent, fileName),

  updateSource: async (id: string, patch: Partial<ConfigSource>): Promise<void> =>
    configSourceManager.updateSource(id, patch),

  removeSource: async (id: string): Promise<void> =>
    configSourceManager.removeSource(id),

  activateSource: async (id: string): Promise<void> =>
    configSourceManager.activateSource(id),

  refreshSource: async (id: string): Promise<ConfigSource> =>
    configSourceManager.refreshSource(id),

  getActiveSource: async (): Promise<ConfigSource | undefined> =>
    configSourceManager.getActiveSource(),

  /** 当前激活的学校 ID（引擎侧）。 */
  getActiveSchoolId: (): string => configManager.getActiveSchoolId(),

  /** 激活学校的配置。 */
  getActiveSchoolConfig: (): SchoolConfig => configManager.getActive(),

  /** 校验配置源 URL 是否合规（HTTPS 且非本地）。 */
  isAllowedUrl: isAllowedConfigUrl,
};

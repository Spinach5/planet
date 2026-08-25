/**
 * 配置驱动引擎统一导出入口（barrel）。
 * 避免深路径 import 扩散，服务门面层统一从这里取引擎实例。
 */
export { configManager } from "./ConfigManager";
export { ConfigManager } from "./ConfigManager";
export { compareSemVer, sameMajorVersion, parseSemVer } from "./semver";
export type { SemVer } from "./semver";
export { ConfigFetcher, configFetcher } from "./ConfigFetcher";
export type { ConfigFetcherOptions, ConfigFetchResult } from "./ConfigFetcher";
export { ConfigSourceManager, configSourceManager } from "./ConfigSourceManager";
export type { ConfigSource } from "@/config/schemas/types";
export { validateSchoolConfig } from "@/config/schemas/validate";
export type { SchoolConfig, EndpointConfig, TransformSpec } from "@/config/schemas/types";

/**
 * 可配置请求引擎 — 统一导出入口（L3 门面）。
 * 服务门面层只从这里获取引擎实例与类型。
 */
export { endpointExecutor } from "./executor/EndpointExecutor";
export { EndpointExecutor } from "./executor/EndpointExecutor";
export { TransformPipeline } from "./transform/TransformPipeline";
export { JsonRetAdapter, HtmlRegexAdapter } from "./response/ResponseAdapters";
export { CookieSessionAuth, JwtBearerAuth } from "./auth/AuthStrategies";
export { PaginationResolverImpl } from "./pagination/PaginationResolver";
export { CacheDirectorImpl } from "./cache/CacheDirector";
export {
  TypedError,
  HttpStatusError,
  BizRuleError,
  ResponseParseError,
  MissingParamError,
  AuthExpiredError,
  ConfigError,
} from "./errors";
export type {
  ParamBag,
  ExecuteOptions,
  ParsedResponse,
  ParseContext,
  SessionBag,
  AuthParams,
  RequestConfig,
  AuthStrategy,
  ResponseAdapter,
  PaginationPage,
  CacheDirector,
  EndpointExecutorDeps,
} from "./types";

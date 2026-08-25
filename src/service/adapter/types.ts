/**
 * 可配置请求引擎 — 引擎层类型定义。
 * 与配置数据模型（src/config/schemas/types.ts）分离：本文件描述执行期对象。
 */
import type { EndpointConfig, PaginationSpec, ResponseAdapterKind } from "@/config/schemas/types";

export type ParamBag = Record<string, unknown>;

export interface ExecuteOptions {
  forceRefresh?: boolean;
}

export interface ParsedResponse {
  ret: unknown;
  data: unknown;
  results?: unknown[];
  total?: number;
  /** 原始 JSON（json-ret 适配器提供，供附加业务规则校验如 msg==='ok'） */
  raw?: Record<string, unknown>;
}

export interface ParseContext {
  endpoint?: EndpointConfig;
  [key: string]: unknown;
}

export interface ResponseAdapter {
  readonly kind: ResponseAdapterKind;
  parse: (raw: unknown, context?: ParseContext) => ParsedResponse;
}

export type SessionBag = Record<string, unknown>;

export interface AuthParams {
  username: string;
  password: string;
}

export interface RequestConfig {
  headers: Record<string, string>;
  withCredentials?: boolean;
  responseType?: "text" | "json";
}

export interface AuthStrategy {
  readonly type: string;
  authenticate: (params: AuthParams) => Promise<void>;
  decorateRequest: (config: EndpointConfig) => RequestConfig;
  getSession: () => Promise<SessionBag>;
  clearSession: () => Promise<void>;
}

/** 分页策略的请求结果 */
export interface PaginationPage {
  total: number;
  results: unknown[];
}

export interface PaginationResolver {
  resolve: (
    fetchPage: (size: number) => Promise<PaginationPage>,
    spec: PaginationSpec,
  ) => Promise<unknown[]>;
}

export interface EndpointExecutorDeps {
  adapters: Record<ResponseAdapterKind, ResponseAdapter>;
}

export interface CacheDirector {
  get: <T = unknown>(key: string) => Promise<T | null>;
  set: (key: string, value: unknown, ttl: number) => Promise<void>;
  buildKey: (template: string, params: ParamBag) => string;
  invalidate: (group: string) => Promise<void>;
  clearBySchool: (schoolId: string) => Promise<void>;
}

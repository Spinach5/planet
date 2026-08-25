/**
 * 可配置请求引擎 — 统一请求执行器（L3 核心）。
 * 编排「参数构建 → 请求发送 → 状态校验 → 响应解析 → 变换管线 → 字段映射 → 缓存」全流程。
 * 是所有能力调用的唯一入口。
 */
import { configManager } from "@/service/adapter/config/ConfigManager";
import { hbutRequest } from "@/utils/request";
import type { CacheStore } from "@/service/adapter/cache/CacheDirector";
import type {
  CacheDirector,
  EndpointExecutorDeps,
  PaginationPage,
  ParamBag,
  ParseContext,
  SessionBag,
} from "../types";
import { TransformPipeline } from "../transform/TransformPipeline";
import { PaginationResolverImpl } from "../pagination/PaginationResolver";
import { CacheDirectorImpl } from "../cache/CacheDirector";
import { CookieSessionAuth, JwtBearerAuth } from "../auth/AuthStrategies";
import { JsonRetAdapter, HtmlRegexAdapter, UnsupportedAdapter } from "../response/ResponseAdapters";
import { getField } from "./path";
import type { EndpointConfig, FieldMappingSpec, TransformSpec } from "@/config/schemas/types";
import {
  AuthExpiredError,
  BizRuleError,
  ConfigError,
  HttpStatusError,
  MissingParamError,
} from "../errors";

export interface ExecuteOptions {
  forceRefresh?: boolean;
}

/** 传输层请求函数签名：不同 baseUrl 的 axios 实例形态相同 */
type TransportRequest = typeof hbutRequest;

/** 传输层接口（与 axios 实例形态一致），支持测试注入与多学校独立实例 */
interface TransportLike {
  get: TransportRequest["get"];
  post: TransportRequest["post"];
}

export interface EndpointExecutorOptions {
  /** 传输层（测试 mock / 多学校独立实例） */
  transport?: TransportLike;
  /** xhid 提供者（测试注入） */
  xhidProvider?: () => Promise<string>;
  /** 缓存存储（测试内存 mock） */
  cacheStore?: CacheStore;
}

export class EndpointExecutor {
  private readonly pipeline: TransformPipeline;
  private readonly pagination: PaginationResolverImpl;
  private readonly cache: CacheDirector;
  private readonly adapters: EndpointExecutorDeps["adapters"];
  private readonly authByType = new Map<string, CookieSessionAuth | JwtBearerAuth>();
  private readonly transport: TransportLike;

  constructor(options?: EndpointExecutorOptions) {
    const { transport, xhidProvider, cacheStore } = options ?? {};
    this.transport = transport ?? hbutRequest;
    this.pipeline = new TransformPipeline();
    this.pagination = new PaginationResolverImpl();
    this.cache = new CacheDirectorImpl(() => configManager.getActiveSchoolId(), cacheStore);
    this.adapters = {
      "json-ret": new JsonRetAdapter(),
      "html-regex": new HtmlRegexAdapter(),
      xml: new UnsupportedAdapter("xml"),
      csv: new UnsupportedAdapter("csv"),
    };
    const cookie = xhidProvider ? new CookieSessionAuth(xhidProvider) : new CookieSessionAuth();
    const jwt = new JwtBearerAuth();
    this.authByType.set(cookie.type, cookie);
    this.authByType.set(jwt.type, jwt);
  }

  private getAuth(type: string): CookieSessionAuth | JwtBearerAuth {
    const auth = this.authByType.get(type);
    if (!auth) throw new ConfigError(`未注册的认证策略: ${type}`);
    return auth;
  }

  /** 取 session 中的值；未登录时抛 AuthExpiredError */
  private getSessionValue(session: SessionBag, key: string): unknown {
    const value = session[key];
    if (value === undefined || value === null || value === "") {
      throw new AuthExpiredError(`会话缺少字段: ${key}`);
    }
    return value;
  }

  /** 解析参数：source='args' | 'session' | 'constant'，校验 required 与 default */
  private resolveParams(
    endpoint: EndpointConfig,
    args: ParamBag,
    session: SessionBag,
  ): Record<string, unknown> {
    const params: Record<string, unknown> = {};
    for (const spec of endpoint.params) {
      if (spec.source === "constant") {
        params[spec.name] = spec.value;
        continue;
      }
      const key = spec.key ?? spec.name;
      let value: unknown;
      if (spec.source === "session") {
        value = this.getSessionValue(session, key);
      } else {
        value = args[key];
        if (value === undefined && spec.default !== undefined) {
          value = spec.default;
        }
      }
      if (spec.required && (value === undefined || value === null || value === "")) {
        throw new MissingParamError(key);
      }
      if (value !== undefined) {
        params[spec.name] = spec.type === "number" ? Number(value) : value;
      }
    }
    return params;
  }

  /** 渲染 pathTemplate：{param} 占位符由参数填充并做 URL 编码；无对应参数抛 ConfigError */
  private renderPath(template: string, params: Record<string, unknown>): string {
    return template.replace(/\{(\w+)\}/g, (_, name: string) => {
      const value = params[name];
      if (value === undefined || value === null) {
        throw new ConfigError(`路径模板缺少参数: ${name}`);
      }
      return encodeURIComponent(stringify(value) || "");
    });
  }

  /** 编码 POST 表单体：固定 body 优先，否则由 constant 参数编码 */
  private encodeBody(endpoint: EndpointConfig, params: Record<string, unknown>): string | undefined {
    if (endpoint.body !== undefined) return endpoint.body;
    const entries = endpoint.params
      .filter((p) => p.source === "constant")
      .map((p) => [p.name, stringify(params[p.name])]);
    if (entries.length === 0) return undefined;
    return new URLSearchParams(entries).toString();
  }

  /** 状态校验：HTTP 码 + 业务规则 */
  private checkStatus(endpoint: EndpointConfig, httpStatus: number, parsed: ParseContext): void {
    if (!endpoint.statusCheck.httpCodes.includes(httpStatus)) {
      throw new HttpStatusError(httpStatus);
    }
    const rule = endpoint.statusCheck.bizRule;
    if (!rule) return;
    const actual = getField(parsed, rule.key);
    if (String(actual) !== String(rule.okValue)) {
      throw new BizRuleError(rule.key, actual);
    }
  }

  /** 单个分页页面的请求：返回 { total, results } */
  private readonly requestSinglePage = async (
    endpoint: EndpointConfig,
    args: ParamBag,
    _session: SessionBag,
    size: number,
  ): Promise<PaginationPage> => {
    const spec = endpoint.pagination;
    if (!spec) return { total: 0, results: [] };

    const params = this.resolveParams(endpoint, args, _session);
    // 分页 size 参数以「URL 查询参数」形式追加（sizeParam 形如 'page.size'，不适合做 {占位符}）
    const url = this.appendQuery(this.renderPath(endpoint.pathTemplate, params), spec.sizeParam, String(size));
    const response = await this.dispatchUrl(endpoint, url, params, _session);
    const parsed = this.parseResponse(endpoint, response.data, {
      endpoint,
      params,
    });

    const totalRaw = getField(parsed, spec.totalKey);
    const total = Number(totalRaw);
    // 分页接口默认取 results 字段，resultsKey 可配置（如 trainPlan 也用 results）
    const rawResults = spec.resultsKey === "results" ? parsed.results : undefined;
    const results = Array.isArray(rawResults) ? rawResults : [];
    return { total: Number.isNaN(total) ? 0 : total, results };
  };

  /** 执行入口。 */
  async execute(name: string, args: ParamBag = {}, opts: ExecuteOptions = {}): Promise<unknown> {
    const school = configManager.getActive();
    const endpoint = school.endpoints.find((e) => e.name === name);
    if (!endpoint) throw new ConfigError(`未配置的能力: ${name}`);

    const auth = this.getAuth(school.authStrategy);
    const session = await auth.getSession();
    const params = this.resolveParams(endpoint, args, session);

    // 缓存键构建（含学校前缀），命中直接返回
    const cacheKey = this.cache.buildKey(endpoint.cache.keyTemplate, params);
    if (!opts.forceRefresh && endpoint.cache.ttl !== 0) {
      const cached = await this.cache.get(cacheKey);
      if (cached !== null) return cached;
    }

    let rawData: unknown;
    if (endpoint.pagination) {
      rawData = await this.pagination.resolve(
        async (size) => this.requestSinglePage(endpoint, args, session, size),
        endpoint.pagination,
      );
    } else {
      const response = await this.dispatch(endpoint, params, session);
      const parsed = this.parseResponse(endpoint, response.data, { endpoint, params });
      // 兼容仅返回 results（无 data）的接口（如空教室查询）
      rawData = parsed.data !== undefined ? parsed.data : parsed.results;
    }

    // 变换管线：学校级 transforms 先执行，接口级后执行
    const transforms = this.mergeTransforms(school.transforms, endpoint.transforms);
    const data = transforms.length > 0 ? this.pipeline.run(rawData, transforms) : rawData;

    // 字段映射：未声明字段保持原样透传
    const mapping = endpoint.fieldMapping ?? school.fieldMapping;
    const results = this.applyFieldMapping(data, mapping);

    // 写缓存（fire-and-forget）
    if (endpoint.cache.ttl !== 0) {
      void this.cache.set(cacheKey, results, endpoint.cache.ttl);
    }
    return results;
  }

  /** 发送请求：认证装饰 + 传输层调用（GET / POST）。 */
  private async dispatch(
    endpoint: EndpointConfig,
    params: Record<string, unknown>,
    session: SessionBag,
  ) {
    const url = this.renderPath(endpoint.pathTemplate, params);
    return this.dispatchUrl(endpoint, url, params, session);
  }

  /** 发送请求（URL 已定）：GET / POST。 */
  private async dispatchUrl(
    endpoint: EndpointConfig,
    url: string,
    params: Record<string, unknown>,
    _session: SessionBag,
  ) {
    const school = configManager.getActive();
    const auth = this.getAuth(school.authStrategy);
    const requestConfig = auth.decorateRequest(endpoint);

    if (endpoint.method === "POST") {
      const body = this.encodeBody(endpoint, params);
      return this.transport.post(url, body ?? "", {
        ...requestConfig,
        withCredentials: true,
      });
    }
    return this.transport.get(url, { ...requestConfig, withCredentials: true });
  }

  /** 向 URL 追加查询参数（正确处理已有 ? 的情况）。 */
  private appendQuery(url: string, key: string, value: string): string {
    const sep = url.includes("?") ? "&" : "?";
    return `${url}${sep}${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
  }

  private parseResponse(endpoint: EndpointConfig, raw: unknown, context: ParseContext) {
    const adapter = this.adapters[endpoint.responseAdapter];
    return adapter.parse(raw, context);
  }

  /** 学校级 transforms 先执行，接口级后执行（固定顺序约定）。 */
  private mergeTransforms(
    schoolTransforms: TransformSpec[] | undefined,
    endpointTransforms: TransformSpec[] | undefined,
  ): TransformSpec[] {
    return [...(schoolTransforms ?? []), ...(endpointTransforms ?? [])];
  }

  /**
   * 字段映射（含脱敏 drop / mask）。
   * 只对 fieldMapping 中声明的字段进行转换（重命名、脱敏、丢弃），未声明字段保持原样输出。
   */
  private applyFieldMapping(
    data: unknown,
    mapping: Record<string, FieldMappingSpec> | undefined,
  ): unknown {
    if (!mapping || typeof data !== "object" || data === null) return data;

    const mapObject = (record: Record<string, unknown>): Record<string, unknown> => {
      const out: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(record)) {
        if (!(key in mapping)) {
          out[key] = value;
          continue;
        }
        const spec = mapping[key];
        if (spec.drop) continue; // 丢弃
        const nextKey = spec.to ?? key;
        const nextValue = spec.mask ? applyMask(stringify(value), spec.mask) : value;
        out[nextKey] = nextValue;
      }
      return out;
    };

    if (Array.isArray(data)) {
      return data.map((item) =>
        typeof item === "object" && item !== null
          ? mapObject(item as Record<string, unknown>)
          : item,
      );
    }
    return mapObject(data as Record<string, unknown>);
  }
}

/** 安全字符串化（脱敏模板输入） */
function stringify(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return "";
}

/**
 * 按模板脱敏：'*' 保留原字符，其余字符原样输出。
 * 例：模板 '张**' → 姓 + 后两位星号；'110***1234' 中间三位星号。
 */
function applyMask(value: string, template: string): string {
  if (value === "") return value;
  let result = "";
  let cursor = 0;
  for (const char of template) {
    if (char === "*") {
      result += cursor < value.length ? value[cursor] : "*";
      cursor += 1;
    } else {
      result += char;
    }
  }
  return result;
}

export const endpointExecutor = new EndpointExecutor();

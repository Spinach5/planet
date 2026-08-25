/**
 * 可配置请求引擎 — 类型化错误。
 * 供门面层 / 页面按错误类型区分处理（如会话过期提示重新登录）。
 */

export class TypedError extends Error {
  constructor(message: string, readonly kind: string) {
    super(message);
    this.name = "TypedError";
  }
}

/** HTTP 状态码校验失败 */
export class HttpStatusError extends TypedError {
  readonly status: number;

  constructor(status: number) {
    super(`网络请求失败：HTTP ${String(status)}`, "http-status");
    this.name = "HttpStatusError";
    this.status = status;
  }
}

/** 业务码校验失败（如 ret !== 0） */
export class BizRuleError extends TypedError {
  readonly key: string;
  readonly actual: unknown;

  constructor(key: string, actual: unknown) {
    super(`接口返回异常: ${key}=${String(actual)}`, "biz-rule");
    this.name = "BizRuleError";
    this.key = key;
    this.actual = actual;
  }
}

/** 响应体无法解析（JSON 解析失败等） */
export class ResponseParseError extends TypedError {
  constructor(message = "响应数据解析失败") {
    super(message, "response-parse");
    this.name = "ResponseParseError";
  }
}

/** 必填参数缺失 */
export class MissingParamError extends TypedError {
  readonly paramName: string;

  constructor(paramName: string) {
    super(`缺少必填参数: ${paramName}`, "missing-param");
    this.name = "MissingParamError";
    this.paramName = paramName;
  }
}

/** 会话过期 / 未登录（请求返回 401/403 或会话为空） */
export class AuthExpiredError extends TypedError {
  constructor(message = "登录已过期，请重新登录") {
    super(message, "auth-expired");
    this.name = "AuthExpiredError";
  }
}

/** 配置本身有问题（占位符未定义、配置未注册等） */
export class ConfigError extends TypedError {
  constructor(message: string) {
    super(message, "config");
    this.name = "ConfigError";
  }
}

/**
 * 可配置请求引擎 — 登录步骤管线（step pipeline）。
 * 把「登录 = 固定流程」重构为「登录 = 可配置步骤序列 + 共享上下文」。
 * runner 只负责「按序取步骤 → 查表派发 → 维护上下文」，不关心具体 op 语义；
 * 步骤的组合、顺序、参数与数据流全部由 SchoolConfig.auth.steps 描述。
 * 详见 docs/superpowers/specs/2026-08-26-login-flow-step-pipeline.md。
 */
import type {
    LoginBodyParam,
    LoginFailureRule,
    LoginStep,
    LoginSuccessSpec,
    LoginValueSource,
} from "@/config/schemas/types";
import { ConfigError } from "@/service/adapter/errors";
import type { CaptchaPlugin } from "@/service/captcha";
import { runtimeLogger } from "@/utils/runtimeLogger";
import type { RequestConfig } from "../types";

const FORM_URLENCODED = "application/x-www-form-urlencoded; charset=UTF-8";

/** 登录上下文：初始入参 + 步骤间变量袋 */
export interface LoginContext {
  args: { username: string; password: string };
  values: Record<string, unknown>;
}

/** 登录请求的响应形态（axios 响应子集） */
export interface LoginResponse {
  status: number;
  data: unknown;
  /** 最终响应 URL（传输层自动跟随重定向后的地址）；不可用时为 undefined */
  url?: string;
}

/** 登录传输层（与 axios 实例形态兼容，便于测试注入） */
export interface LoginTransport {
  post: (
    url: string,
    data?: unknown,
    config?: RequestConfig,
  ) => Promise<LoginResponse>;
}

/** 步骤执行依赖：传输层 + 可注入的工具（便于测试） */
export interface StepDeps {
  transport: LoginTransport;
  /** CookieManager.clearAll */
  clearCookies: () => Promise<void>;
  /** loginEncrypt：rsa 时按公钥加密，none 时明文透传由 encryptPassword 步骤处理 */
  encrypt: (password: string, publicKey?: string) => string;
  /** 验证码插件注册表查找：未知 provider 返回 undefined，由执行器抛 ConfigError */
  getCaptchaPlugin: (provider: string) => CaptchaPlugin | undefined;
}

/** 原子步骤执行器：按 op 注册；无返回值，产出写入 ctx.values */
export type StepExecutor = (
  step: LoginStep,
  ctx: LoginContext,
  deps: StepDeps,
) => Promise<void>;

/** 取值来源解析（args / step / constant 三分支）。 */
export function resolveValue(src: LoginValueSource, ctx: LoginContext): unknown {
  switch (src.source) {
    case "args": {
      const key = src.key as keyof LoginContext["args"];
      return ctx.args[key];
    }
    case "step":
      return ctx.values[src.from];
    case "constant":
      return src.value;
  }
}

function isEmptyValue(value: unknown): boolean {
  return value === undefined || value === null || value === "";
}

/** 表单字段值字符串化（constant 来源等）。 */
function toFormString(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return "";
}

/** 构建登录表单体：required 缺失抛错；omitEmpty 时空值不发送（如 jcaptchaCode）。 */
export function buildBody(params: LoginBodyParam[], ctx: LoginContext): string {
  const entries: Array<[string, string]> = [];
  for (const param of params) {
    const value = resolveValue(param.value, ctx);
    if (param.required && isEmptyValue(value)) {
      throw new ConfigError(`登录参数缺少必填值: ${param.name}`);
    }
    if (param.omitEmpty && isEmptyValue(value)) continue;
    entries.push([param.name, toFormString(value)]);
  }
  return new URLSearchParams(entries).toString();
}

/** 登录成功判定（纯函数，严格由 success 配置驱动，无隐式兼容分支）。 */
function isLoginSuccess(
  success: LoginSuccessSpec,
  failureRule: LoginFailureRule | undefined,
  response: LoginResponse,
  requestedPath: string,
): boolean {
  if (success.type === "biz-rule") {
    const data = parseJsonResponse(response.data);
    return (
      String(getFieldValue(data, success.bizRule.key)) ===
      String(success.bizRule.okValue)
    );
  }
  // http-redirect：300 ≤ status < 400
  const range = success.redirectRange ?? [300, 400];
  if (response.status >= range[0] && response.status < range[1]) {
    return true;
  }
  // followRedirects：RN 原生网络层自动跟随 302，服务端重定向成功后最终表现为
  // 200 + 目标页。与旧 hubt/auth.ts 的 200 兜底对齐：
  // 200 且（响应体非 JSON，或业务码为失败规则的成功值）视为跟随后的成功。
  if (success.followRedirects && response.status === 200) {
    // 优先用最终响应 URL 判定：路径与请求路径不同 = 服务器返回了重定向并被跟随。
    // 失败响应（服务端直接 200 返回登录页/错误页）无重定向，路径与请求一致。
    if (response.url) {
      return extractPath(response.url) !== requestedPath;
    }
    // responseURL 不可用（测试注入/极端环境）的兜底：响应体带非空服务端错误文案
    // （HTML var error）→ 失败；否则非 JSON 或业务码为成功值 → 成功。
    if (extractHtmlError(response.data) !== "") return false;
    const data = parseJsonResponse(response.data);
    if (Object.keys(data).length === 0) return true;
    if (failureRule) {
      const value = getFieldValue(data, failureRule.key);
      if (
        value !== undefined &&
        value !== null &&
        toFormString(value) === toFormString(failureRule.notOkValue)
      ) {
        return true;
      }
    }
  }
  return false;
}

/** 从绝对 URL 提取路径部分（不含 query/hash），如 'https://a.b/c/d?x=1' → '/c/d'。 */
function extractPath(url: string): string {
  const noOrigin = url.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/i, "");
  return noOrigin.split(/[?#]/)[0] || "/";
}

/** 从 HTML 响应提取服务端注入的错误文案（如正方教务登录页的 var error = "..."）。 */
function extractHtmlError(data: unknown): string {
  if (typeof data !== "string") return "";
  const match = /\bvar\s+error\s*=\s*["']([^"']+)["']/.exec(data);
  return match?.[1]?.trim() ?? "";
}

/** 提取登录失败提示（纯函数）：业务码命中 failureRule → 密码错误类，否则取 message/msg 或 HTTP 状态。 */
function extractLoginErrorMessage(
  failureRule: LoginFailureRule | undefined,
  response: LoginResponse,
): string {
  const data = parseJsonResponse(response.data);
  if (failureRule) {
    const value = getFieldValue(data, failureRule.key);
    // 与旧流程一致：业务码存在且非 notOkValue 视为密码错误
    if (
      value !== undefined &&
      value !== null &&
      toFormString(value) !== toFormString(failureRule.notOkValue)
    ) {
      if (failureRule.messageKey) {
        const msg = getFieldValue(data, failureRule.messageKey);
        if (typeof msg === "string" && msg !== "") return msg;
      }
      return "密码输入错误";
    }
  }
  const bizMsg = getFieldValue(data, "message") ?? getFieldValue(data, "msg");
  if (typeof bizMsg === "string" && bizMsg !== "") return bizMsg;
  // 非 JSON 响应（HTML）：提取服务端注入的错误文案（正方教务登录页 var error = "..."）
  const htmlError = extractHtmlError(response.data);
  if (htmlError !== "") return htmlError;
  if (response.status !== 200) {
    return `HTTP 错误: ${String(response.status)}`;
  }
  return "登录失败";
}

/** 尝试将响应体解析为 JSON 对象（axios responseType='text' 时 data 为字符串）。 */
function parseJsonResponse(data: unknown): Record<string, unknown> {
  if (typeof data === "object" && data !== null) {
    return data as Record<string, unknown>;
  }
  if (typeof data === "string") {
    try {
      const parsed: unknown = JSON.parse(data);
      if (typeof parsed === "object" && parsed !== null) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // 非 JSON（如重定向后的 HTML 页面）
    }
  }
  return {};
}

/** 按点路径读取对象字段（如 'a.b.c'）。 */
function getFieldValue(
  obj: Record<string, unknown>,
  path: string,
): unknown {
  let current: unknown = obj;
  for (const segment of path.split(".")) {
    if (typeof current !== "object" || current === null) return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

/** 截断响应体摘要（便于日志排查，避免整页 HTML 刷屏）。 */
function summarizeBody(data: unknown, maxLen = 300): string {
  const text =
    typeof data === "string" ? data : JSON.stringify(data ?? "");
  return text.length > maxLen ? `${text.slice(0, maxLen)}…` : text;
}

/** 原子步骤执行器注册表：按 op 派发，穷尽四个 op。 */
const stepExecutors = new Map<LoginStep["op"], StepExecutor>([
  [
    "clearCookies",
    async (step, _ctx, deps) => {
      if (step.op !== "clearCookies") {
        throw new ConfigError("步骤执行器类型不匹配");
      }
      await deps.clearCookies();
    },
  ],
  [
    // 纯同步计算（无 await）；保持 async 以符合 StepExecutor 签名
    "encryptPassword",
    // eslint-disable-next-line @typescript-eslint/require-await
    async (step, ctx, deps) => {
      if (step.op !== "encryptPassword") {
        throw new ConfigError("步骤执行器类型不匹配");
      }
      const plain = resolveValue(step.input, ctx);
      if (typeof plain !== "string") {
        throw new ConfigError("encryptPassword 的 input 必须解析为字符串");
      }
      const encrypted =
        step.algorithm === "rsa" ? deps.encrypt(plain, step.publicKey) : plain;
      ctx.values[step.output] = encrypted;
    },
  ],
  [
    "solveCaptcha",
    async (step, ctx, deps) => {
      if (step.op !== "solveCaptcha") {
        throw new ConfigError("步骤执行器类型不匹配");
      }
      const plugin = deps.getCaptchaPlugin(step.provider);
      if (!plugin) {
        throw new ConfigError(`未知验证码插件: ${step.provider}`);
      }
      const options = step.options ?? {};
      plugin.validateOptions?.(options);
      const result = await plugin.solve(options);
      if (result.success && result.credential) {
        ctx.values[step.output] = result.credential;
        return;
      }
      if (!step.optional) {
        throw new Error("验证码求解失败");
      }
      runtimeLogger.warn("LoginPipeline", "验证码求解失败，尝试无验证码登录");
    },
  ],
  [
    "loginRequest",
    async (step, ctx, deps) => {
      if (step.op !== "loginRequest") {
        throw new ConfigError("步骤执行器类型不匹配");
      }
      const body = buildBody(step.body, ctx);
      runtimeLogger.info("LoginPipeline", `提交登录请求: POST ${step.pathTemplate}`);
      const response = await deps.transport.post(step.pathTemplate, body, {
        headers: step.headers ?? { "Content-Type": FORM_URLENCODED },
        withCredentials: true,
      });
      if (!isLoginSuccess(step.success, step.failureRule, response, step.pathTemplate)) {
        await deps.clearCookies();
        const message = extractLoginErrorMessage(step.failureRule, response);
        runtimeLogger.error(
          "LoginPipeline",
          `登录请求失败: ${message} (status=${String(response.status)}, url=${response.url ?? "未知"})`,
          summarizeBody(response.data),
        );
        throw new Error(message);
      }
      runtimeLogger.info(
        "LoginPipeline",
        `登录请求成功 (status=${String(response.status)})`,
      );
      if (step.output) {
        ctx.values[step.output] = response.data;
      }
    },
  ],
]);

/**
 * 编排器：按序执行 steps，维护共享上下文。
 * 步骤抛错则整体失败（约定：loginRequest 是「成功判定」步骤，失败时在步骤内部抛错）。
 */
export async function runLoginSteps(
  steps: LoginStep[],
  args: { username: string; password: string },
  deps: StepDeps,
): Promise<void> {
  const ctx: LoginContext = { args, values: {} };
  for (const step of steps) {
    const executor = stepExecutors.get(step.op);
    if (!executor) {
      throw new ConfigError(`未知登录步骤操作: ${step.op}`);
    }
    await executor(step, ctx, deps);
  }
}

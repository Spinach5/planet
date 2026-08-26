/**
 * 可配置请求引擎 — 登录步骤管线（step pipeline）。
 * 把「登录 = 固定流程」重构为「登录 = 可配置步骤序列 + 共享上下文」。
 * runner 只负责「按序取步骤 → 查表派发 → 维护上下文」，不关心具体 op 语义；
 * 步骤的组合、顺序、参数与数据流全部由 SchoolConfig.auth.steps 描述。
 * 详见 docs/superpowers/specs/2026-08-26-login-flow-step-pipeline.md。
 */
import { ConfigError } from "@/service/adapter/errors";
import { runtimeLogger } from "@/utils/runtimeLogger";
import type {
  LoginBodyParam,
  LoginFailureRule,
  LoginStep,
  LoginSuccessSpec,
  LoginValueSource,
} from "@/config/schemas/types";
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
  /** 验证码求解器注册表查找：未知 provider 返回 undefined，由执行器抛 ConfigError */
  getCaptchaSolver: (provider: string) => CaptchaSolver | undefined;
}

/** 验证码求解器参数（协议族可变化维度，全部可选、缺省沿用各实现默认值） */
export interface CaptchaSolverOptions {
  captchaId?: string;
  baseUrl?: string;
  aiSolveUrl?: string;
  referer?: string;
}

/** 验证码求解结果 */
export interface CaptchaSolveResult {
  success: boolean;
  validate?: string;
}

/** 验证码求解器：按 provider 名注册，由配置驱动选择；协议实现（MD5/JSONP 等）留在求解器内 */
export type CaptchaSolver = (
  options?: CaptchaSolverOptions,
) => Promise<CaptchaSolveResult>;

/** 验证码求解器注册表：provider 名 → 求解实现（新协议族新增实现并注册一行即可） */
const captchaSolvers = new Map<string, CaptchaSolver>();

/** 注册验证码求解器（内置 "chaoxing-slide" 见 AuthStrategies 模块加载时注册）。 */
export function registerCaptchaSolver(
  provider: string,
  solver: CaptchaSolver,
): void {
  captchaSolvers.set(provider, solver);
}

/** 按 provider 名取求解器；未注册返回 undefined。 */
export function getCaptchaSolver(provider: string): CaptchaSolver | undefined {
  return captchaSolvers.get(provider);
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
  response: LoginResponse,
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
  return response.status >= range[0] && response.status < range[1];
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
      const solver = deps.getCaptchaSolver(step.provider);
      if (!solver) {
        throw new ConfigError(`未知验证码求解器: ${step.provider}`);
      }
      const result = await solver({
        captchaId: step.captchaId,
        baseUrl: step.baseUrl,
        aiSolveUrl: step.aiSolveUrl,
        referer: step.referer,
      });
      if (result.success && result.validate) {
        ctx.values[step.output] = result.validate;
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
      if (!isLoginSuccess(step.success, response)) {
        await deps.clearCookies();
        throw new Error(extractLoginErrorMessage(step.failureRule, response));
      }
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

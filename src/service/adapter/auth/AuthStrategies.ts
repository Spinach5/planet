/**
 * 可配置请求引擎 — 认证策略适配器。
 * 抽象「如何建立会话、如何装饰请求、会话中可注入哪些参数」。
 * CookieSessionAuth.authenticate 三分支：
 *   ① 配置缺 auth 段 → 回退旧硬编码登录流程（hbutAuth）；
 *   ② auth.steps 存在 → 直接按步骤序列执行；
 *   ③ auth 只有旧 login/password/captcha 糖 → synthesizeSteps 编译为步骤后执行。
 * 步骤的编排与数据流由配置驱动，见 docs/superpowers/specs/2026-08-26-login-flow-step-pipeline.md。
 */
import type {
    AuthConfig,
    EndpointConfig,
    LoginBodyParam,
    LoginStep,
    LoginSuccessSpec,
} from "@/config/schemas/types";
import { configManager } from "@/service/adapter/config/ConfigManager";
import { ConfigError } from "@/service/adapter/errors";
import { getCaptchaPlugin } from "@/service/captcha";
import "@/service/captcha/plugins"; // 副作用：注册内置验证码插件（组合根）
import { getXhid } from "@/service/hubt/GetXhid";
import { auth as hbutAuth } from "@/service/hubt/auth";
import userManager from "@/service/userInfo";
import encryptPassword from "@/utils/hbut/loginEncrypt";
import { clearHbutCookies, hbutRequest } from "@/utils/request";
import { runtimeLogger } from "@/utils/runtimeLogger";
import type { AuthParams, AuthStrategy, RequestConfig, SessionBag } from "../types";
import type { LoginTransport, StepDeps } from "./LoginPipeline";
import { runLoginSteps } from "./LoginPipeline";

const FORM_URLENCODED = "application/x-www-form-urlencoded; charset=UTF-8";

/**
 * 包装 hbutRequest：提取最终响应 URL（RN 原生层自动跟随 302 后 XHR 的 responseURL），
 * 供登录成功判定区分「重定向跟随后的成功页」与「服务端直接 200 返回的登录页」。
 */
const defaultLoginTransport: LoginTransport = {
  post: async (url, data, config) => {
    const res = await hbutRequest.post(url, data, config);
    const rawRequest = res.request as { responseURL?: unknown } | undefined;
    return {
      status: res.status,
      data: res.data,
      url:
        typeof rawRequest?.responseURL === "string"
          ? rawRequest.responseURL
          : undefined,
    };
  },
};

/**
 * CookieSessionAuth（cookie-rsa-captcha）。
 * 会话建立在教务系统 Cookie 之上，xhid 通过 getXhid() 获取并缓存。
 */
export class CookieSessionAuth implements AuthStrategy {
  readonly type = "cookie-rsa-captcha";

  /** 测试注入点：可传入返回固定 xhid 的提供者、自定义传输层，避免真实网络调用 */
  constructor(
    private readonly xhidProvider?: () => Promise<string>,
    private readonly transport: LoginTransport = defaultLoginTransport,
  ) {}

  async authenticate(params: AuthParams): Promise<void> {
    const school = configManager.getActive();
    const auth = school.auth;
    if (!auth) {
      // 旧配置回退：配置源缺少 auth 段，临时走旧硬编码登录流程
      runtimeLogger.warn("Auth", "配置缺少 auth 段，使用旧硬编码登录流程");
      return this.authenticateLegacy(params);
    }
    // steps 为首选；旧 login/password/captcha 糖经 synthesizeSteps 编译为同一步骤序列
    const steps = auth.steps ?? synthesizeSteps(auth);
    await runLoginSteps(steps, params, this.buildDeps());
  }

  /** 旧硬编码登录流程（配置缺 auth 段时的临时回退）。 */
  private async authenticateLegacy(params: AuthParams): Promise<void> {
    const result = await hbutAuth(params.username, params.password);
    if (!result.success) {
      throw new Error(result.message);
    }
  }

  /** 组装默认步骤执行依赖（可被测试注入的传输层保留，其余用真实工具与验证码插件注册表）。 */
  private buildDeps(): StepDeps {
    return {
      transport: this.transport,
      clearCookies: clearHbutCookies,
      encrypt: encryptPassword,
      getCaptchaPlugin,
    };
  }

  decorateRequest(_config: EndpointConfig): RequestConfig {
    return {
      headers: { "Content-Type": FORM_URLENCODED },
      withCredentials: true,
    };
  }

  async getSession(): Promise<SessionBag> {
    const xhid = this.xhidProvider ? await this.xhidProvider() : await getXhid();
    return { xhid };
  }

  async clearSession(): Promise<void> {
    await clearHbutCookies();
  }
}

/**
 * JwtBearerAuth（自有后端，jwt-bearer）— 预留，本期不迁移自有后端接口。
 * 会话建立在 serverToken（JWT）之上。
 */
export class JwtBearerAuth implements AuthStrategy {
  readonly type = "jwt-bearer";

  // 自有后端登录接口当前未在配置引擎范围，保持抛错占位（满足 AuthStrategy 异步签名）
  // eslint-disable-next-line @typescript-eslint/require-await
  async authenticate(params: AuthParams): Promise<void> {
    void params;
    throw new Error("JwtBearerAuth 尚未接入登录接口");
  }

  decorateRequest(_config: EndpointConfig): RequestConfig {
    const token = userManager.getServerToken();
    return {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    };
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async getSession(): Promise<SessionBag> {
    return { userId: userManager.getServerUserId() };
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async clearSession(): Promise<void> {
    userManager.setServerToken("");
  }
}

/**
 * 兼容适配器：把上一版 auth.login/password/captcha（兼容糖）确定性编译为固定步骤序列：
 * clearCookies → encryptPassword → solveCaptcha（配置声明时）→ loginRequest。
 * 纯函数、一次性，仅存在于「旧糖 → 新步骤」的过渡期；官方配置补齐 steps 后即可移除。
 */
function synthesizeSteps(auth: AuthConfig): LoginStep[] {
  const steps: LoginStep[] = [{ id: "clear", op: "clearCookies" }];

  steps.push({
    id: "pwd",
    op: "encryptPassword",
    algorithm: auth.password?.type === "rsa" ? "rsa" : "none",
    publicKey:
      auth.password?.type === "rsa" ? auth.password.publicKey : undefined,
    input: { source: "args", key: "password" },
    output: "encryptedPassword",
  });

  if (auth.captcha?.type === "chaoxing-slide") {
    const options: Record<string, unknown> = {
      captchaId: auth.captcha.captchaId,
    };
    if (auth.captcha.baseUrl !== undefined) {
      options.baseUrl = auth.captcha.baseUrl;
    }
    if (auth.captcha.aiSolveUrl !== undefined) {
      options.aiSolveUrl = auth.captcha.aiSolveUrl;
    }
    if (auth.captcha.referer !== undefined) {
      options.referer = auth.captcha.referer;
    }
    steps.push({
      id: "captcha",
      op: "solveCaptcha",
      provider: "chaoxing-slide",
      options,
      output: "validate",
      optional: true,
    });
  }

  const login = auth.login;
  if (!login) {
    throw new ConfigError("登录配置缺少 login 段，无法编译为登录步骤");
  }
  const passwordField = login.passwordField ?? "password";
  const body: LoginBodyParam[] = login.params.map((spec) => {
    const base = { name: spec.name, required: spec.required };
    if (spec.source === "constant") {
      return {
        ...base,
        value: {
          source: "constant" as const,
          value: spec.value as string | number | boolean,
        },
      };
    }
    if (spec.source === "session") {
      throw new ConfigError(`登录参数不支持 session 来源: ${spec.name}`);
    }
    const key = spec.key ?? spec.name;
    if (key === "username") {
      return { ...base, value: { source: "args" as const, key: "username" } };
    }
    if (key === passwordField) {
      return {
        ...base,
        value: { source: "step" as const, from: "encryptedPassword" },
      };
    }
    if (key === "jcaptchaCode") {
      return {
        ...base,
        value: { source: "step" as const, from: "validate" },
        omitEmpty: true,
      };
    }
    // 其余 args 键：透传入参，空值不发送（等价旧 buildLoginBody 的 args[key]）
    return {
      ...base,
      value: { source: "args" as const, key },
      omitEmpty: true,
    };
  });

  // 旧糖语义即旧 hbutAuth 流程：RN 原生网络层跟随 302，成功最终表现为 200 + 目标页，
  // 故 http-redirect 强制补充 followRedirects，保证旧配置源行为不回归。
  const success: LoginSuccessSpec =
    login.success.type === "http-redirect"
      ? { ...login.success, followRedirects: true }
      : login.success;

  steps.push({
    id: "submit",
    op: "loginRequest",
    method: login.method,
    pathTemplate: login.pathTemplate,
    body,
    success,
    failureRule: login.failureRule,
  });
  return steps;
}

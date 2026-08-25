/**
 * 可配置请求引擎 — 认证策略适配器。
 * 抽象「如何建立会话、如何装饰请求、会话中可注入哪些参数」。
 */
import { getXhid } from "@/service/hubt/GetXhid";
import { auth as hbutAuth } from "@/service/hubt/auth";
import { clearHbutCookies } from "@/utils/request";
import userManager from "@/service/userInfo";
import type { AuthParams, AuthStrategy, RequestConfig, SessionBag } from "../types";
import type { EndpointConfig } from "@/config/schemas/types";

const FORM_URLENCODED = "application/x-www-form-urlencoded; charset=UTF-8";

/**
 * CookieSessionAuth（HBUT，cookie-rsa-captcha）。
 * 会话建立在教务系统 Cookie 之上，xhid 通过 getXhid() 获取并缓存。
 */
export class CookieSessionAuth implements AuthStrategy {
  readonly type = "cookie-rsa-captcha";

  /** 测试注入点：可传入返回固定 xhid 的提供者，避免真实网络调用 */
  constructor(private readonly xhidProvider?: () => Promise<string>) {}

  async authenticate(params: AuthParams): Promise<void> {
    const result = await hbutAuth(params.username, params.password);
    if (!result.success) {
      throw new Error(result.message);
    }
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

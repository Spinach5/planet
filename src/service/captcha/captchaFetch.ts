/**
 * 验证码请求（RN 内置 fetch）。
 *
 * 历史教训：Android 上 RN fetch 底层是 OkHttp（Conscrypt TLS），其 TLS 指纹
 * 与浏览器差异较大，超星 WAF 可能在握手阶段拒绝连接（见 docs/superpowers/specs/
 * 2026-08-28-captcha-chaoxing-tls-handshake-failure.md）。当前按需求回归内置
 * fetch；若再次出现握手失败，需回到浏览器指纹方案。
 */
import { runtimeLogger } from "@/utils/runtimeLogger";

/** captchaFetch 的请求参数（fetch 的安全子集） */
export interface CaptchaFetchInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  /** 等价于浏览器的 Referer 头（RN fetch 不支持 referrer 选项，手动下发） */
  referrer?: string;
}

/** captchaFetch 的响应 */
export interface CaptchaFetchResponse {
  readonly status: number;
  readonly text: string;
}

/** 单请求超时 */
const REQUEST_TIMEOUT_MS = 20_000;

/**
 * 发起验证码域名的请求（RN 内置 fetch，三端统一）。
 */
export async function captchaFetch(
  url: string,
  init?: CaptchaFetchInit,
): Promise<CaptchaFetchResponse> {
  const res = await withTimeout(
    fetch(url, {
      method: init?.method ?? "GET",
      headers: {
        ...(init?.headers ?? {}),
        ...(init?.referrer ? { Referer: init.referrer } : {}),
      },
      body: init?.body,
      credentials: "include",
    }),
    REQUEST_TIMEOUT_MS,
  );
  return { status: res.status, text: await res.text() };
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          runtimeLogger.warn("CaptchaBridge", "验证码请求超时（20s）");
          reject(new Error("验证码请求超时"));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * 验证码 WebView 网络桥。
 *
 * 背景：Android/iOS 上 RN 的 fetch 底层是 OkHttp（Conscrypt TLS），JA3/JA4 指纹
 * 与真实浏览器差异大，超星 WAF 会在 TLS 握手阶段直接拒绝非浏览器指纹的连接
 * （握手发生在 HTTP 之前，改 UA/Referer 无效）。
 *
 * 方案：把对验证码域名的请求转发进隐藏 WebView（Chromium / WKWebView 网络栈）
 * 执行，TLS 指纹、HTTP/2 行为与真实浏览器一致；Web 平台直接用浏览器 fetch。
 *
 * 用法：由 <CaptchaWebViewHost /> 挂载宿主（setCaptchaBridge / setCaptchaBridgeReady），
 * 服务层统一调用 captchaFetch() 发请求。
 */
import { runtimeLogger } from "@/utils/runtimeLogger";
import { Platform } from "react-native";

/** captchaFetch 的请求参数（fetch 的安全子集） */
export interface CaptchaFetchInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  /** 以 fetch 的 referrer + unsafe-url 策略发送，等价于浏览器的 Referer 头 */
  referrer?: string;
}

/** captchaFetch 的响应 */
export interface CaptchaFetchResponse {
  readonly status: number;
  readonly text: string;
}

type InjectFn = (script: string) => void;

interface BridgeResult {
  type?: string;
  id?: number;
  status?: number;
  text?: string;
  error?: string;
}

interface PendingEntry {
  resolve: (res: CaptchaFetchResponse) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const RESULT_TYPE = "captcha-web-result";
/** WebView 内部探针日志消息类型（复用 postMessage 通道） */
const LOG_TYPE = "captcha-web-log";
/** 单请求超时（含等待 WebView 就绪） */
const REQUEST_TIMEOUT_MS = 20_000;

/**
 * 注入 WebView 的桥接脚本：IIFE 定义 __captchaWebFetch（发起 fetch 并把结果
 * postMessage 回 RN）后立即自闭合；调用部分在全局作用域拼接 payload 后执行。
 * 请求参数对象由 RN 侧 JSON 序列化后拼接。
 * 注意：IIFE 必须闭合——evaluateJavascript 对语法错误静默失败，表现为请求无响应。
 * 探针：脚本经 postMessage 回传 [cxbridge] 日志，用于确认脚本真实执行与 fetch 状态。
 */
const BRIDGE_PREFIX = `(function(){
function cxlog(m){
window.ReactNativeWebView.postMessage(JSON.stringify({type:"${LOG_TYPE}",text:"[cxbridge] "+m}));
}
if(!window.__captchaWebFetch){
window.__captchaWebFetch=function(req){
cxlog("start id="+req.id);
var opt={method:req.method||"GET",credentials:"include",headers:req.headers||{}};
if(req.body){opt.body=req.body;}
if(req.referrer){opt.referrer=req.referrer;opt.referrerPolicy="unsafe-url";}
fetch(req.url,opt).then(function(res){
return res.text().then(function(text){
cxlog("done id="+req.id+" status="+res.status);
window.ReactNativeWebView.postMessage(JSON.stringify({type:"${RESULT_TYPE}",id:req.id,status:res.status,text:text}));
});
}).catch(function(err){
cxlog("error id="+req.id+" "+String((err&&err.message)||err));
window.ReactNativeWebView.postMessage(JSON.stringify({type:"${RESULT_TYPE}",id:req.id,error:String((err&&err.message)||err)}));
});
};
}
})();
window.__captchaWebFetch(
`;

let injectScript: InjectFn | null = null;
let bridgeReady = false;
let readyWaiters: Array<(ok: boolean) => void> = [];
const pending = new Map<number, PendingEntry>();
let seq = 0;

/** 宿主挂载时注册注入函数；卸载时传 null 并让所有等待者失败 */
export function setCaptchaBridge(inject: InjectFn | null): void {
  injectScript = inject;
  if (!inject) {
    bridgeReady = false;
    const waiters = readyWaiters;
    readyWaiters = [];
    for (const fn of waiters) fn(false);
    failAllPending(new Error("验证码 WebView 已卸载"));
  }
}

/** WebView 加载完成（可安全 injectJavaScript）时由宿主调用 */
export function setCaptchaBridgeReady(value: boolean): void {
  if (bridgeReady === value) return;
  bridgeReady = value;
  if (!value) return;
  runtimeLogger.info("CaptchaBridge", "验证码 WebView 已就绪");
  const waiters = readyWaiters;
  readyWaiters = [];
  for (const fn of waiters) fn(true);
}

/** 宿主 onMessage 透传到此：探针日志写 runtimeLogger，结果按 id 关联回对应请求 */
export function handleCaptchaBridgeMessage(data: string): void {
  let msg: BridgeResult;
  try {
    msg = JSON.parse(data) as BridgeResult;
  } catch {
    return;
  }
  if (msg.type === LOG_TYPE) {
    if (typeof msg.text === "string" && msg.text.length > 0) {
      runtimeLogger.debug("CaptchaBridge", msg.text);
    }
    return;
  }
  if (msg.type !== RESULT_TYPE || typeof msg.id !== "number") return;
  const entry = pending.get(msg.id);
  if (!entry) return;
  pending.delete(msg.id);
  clearTimeout(entry.timer);
  if (typeof msg.error === "string" && msg.error.length > 0) {
    runtimeLogger.warn("CaptchaBridge", `WebView 内请求失败: ${msg.error}`);
    entry.reject(new Error(msg.error));
    return;
  }
  entry.resolve({ status: msg.status ?? 0, text: msg.text ?? "" });
}

/**
 * 发起验证码域名的请求。
 * 原生端经隐藏 WebView（浏览器 TLS 指纹）；Web 端直接用浏览器 fetch。
 */
export async function captchaFetch(
  url: string,
  init?: CaptchaFetchInit,
): Promise<CaptchaFetchResponse> {
  if (Platform.OS === "web") {
    const res = await fetch(url, {
      method: init?.method ?? "GET",
      headers: init?.headers,
      body: init?.body,
      credentials: "include",
      referrer: init?.referrer,
      referrerPolicy: "unsafe-url",
    });
    return { status: res.status, text: await res.text() };
  }
  return bridgeFetch(url, init ?? {});
}

async function bridgeFetch(
  url: string,
  init: CaptchaFetchInit,
): Promise<CaptchaFetchResponse> {
  const inject = injectScript;
  if (!inject) {
    throw new Error("验证码 WebView 未挂载（缺少 CaptchaWebViewHost）");
  }
  await waitReady(REQUEST_TIMEOUT_MS);
  const id = ++seq;
  const payload = JSON.stringify({
    id,
    url,
    method: init.method,
    headers: init.headers,
    body: init.body,
    referrer: init.referrer,
  });
  const script = `${BRIDGE_PREFIX}${payload});true;`;
  return new Promise<CaptchaFetchResponse>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      runtimeLogger.warn("CaptchaBridge", "验证码请求超时（20s）");
      reject(new Error("验证码请求超时"));
    }, REQUEST_TIMEOUT_MS);
    pending.set(id, { resolve, reject, timer });
    inject(script);
  });
}

async function waitReady(timeoutMs: number): Promise<void> {
  if (bridgeReady) return;
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const finish = (ok: boolean): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      readyWaiters = readyWaiters.filter((fn) => fn !== finish);
      if (ok) resolve();
      else {
        runtimeLogger.warn(
          "CaptchaBridge",
          "等待验证码 WebView 就绪超时，请确认原生包已重新构建",
        );
        reject(new Error("验证码 WebView 未就绪"));
      }
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    readyWaiters.push(finish);
  });
}

function failAllPending(err: Error): void {
  for (const entry of pending.values()) {
    clearTimeout(entry.timer);
    entry.reject(err);
  }
  pending.clear();
}

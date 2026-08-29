/* eslint-disable */
import { CAPTCHA_BASE, HBUT_BASE, SERVER_BASE } from "@/config/api";
import { ConfigError } from "@/service/adapter/errors";
import { runtimeLogger } from "@/utils/runtimeLogger";
import CryptoJS from "crypto-js";
import { captchaFetch } from "../captchaFetch";
import type {
    CaptchaPlugin,
    CaptchaPluginOptions,
    CaptchaSolveResult,
} from "../types";

const DEFAULT_CAPTCHA_ID = "fdHguSojgSJag5B74ij8Bu8ZAzWlNgXM";
/** 默认发送给超星的 referer（教务登录页 URL） */
const DEFAULT_REFERER_LOGIN = HBUT_BASE + "/admin/login";
/** 默认 AI 缺口求解服务（自有后端） */
const DEFAULT_AI_SOLVE_URL = SERVER_BASE + "/api/captcha/solve";
/** AI 缺口识别请求超时 */
const AI_SOLVE_TIMEOUT_MS = 15_000;
/** 整个求解流程的总时长预算：超预算立即放弃重试，避免登录长时间无反馈 */
const SOLVE_BUDGET_MS = 45_000;

/** 超星滑块插件专属参数（从透传 options 中提取，全部可选、缺省沿用旧默认值） */
export interface ChaoxingOptions {
  captchaId?: string;
  baseUrl?: string;
  aiSolveUrl?: string;
  referer?: string;
}

function uuid4(): string {
  const arr: string[] = [];
  const key = "0123456789abcdef";
  for (let i = 0; i < 36; i++)
    arr[i] = key.charAt(Math.floor(Math.random() * 16));
  arr[14] = "4";
  arr[19] = key.charAt((parseInt(arr[19], 16) & 3) | 8);
  arr[8] = arr[13] = arr[18] = arr[23] = "-";
  return arr.join("");
}

function parseJSONP(text: string): Record<string, unknown> {
  const start = text.indexOf("{");
  if (start === -1) throw new Error("JSONP 响应中未找到 JSON 对象");
  let depth = 0,
    end = -1;
  for (let i = start; i < text.length; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}") {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end === -1) throw new Error("JSONP 响应中 JSON 对象未闭合");
  return JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
}

async function callCaptchaServer(
  shadeImage: string,
  cutoutImage: string,
  aiSolveUrl: string,
): Promise<number> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_SOLVE_TIMEOUT_MS);
  try {
    const res = await fetch(aiSolveUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shadeImage, cutoutImage }),
      signal: controller.signal,
    });
    const data = (await res.json()) as {
      success: boolean;
      data?: { x?: number };
    };
    const x = data?.data?.x ?? 0;
    runtimeLogger.info("Captcha", `AI 识别返回缺口 x=${x}`);
    return x;
  } catch (e) {
    const aborted =
      e instanceof Error && e.name === "AbortError" ? "（超时中止）" : "";
    runtimeLogger.warn("Captcha", `AI 识别请求失败${aborted}`, e);
    return 0;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 求解超星滑块验证码（原始协议函数，供旧回退路径与插件 solve 共用）。
 * captchaId / baseUrl / aiSolveUrl / referer 均可由调用方按学校配置注入；未传时沿用旧默认值。
 */
export async function solveCaptcha(options?: ChaoxingOptions): Promise<{
  success: boolean;
  validate?: string;
}> {
  const captchaId = options?.captchaId ?? DEFAULT_CAPTCHA_ID;
  const baseUrl = options?.baseUrl ?? CAPTCHA_BASE;
  const aiSolveUrl = options?.aiSolveUrl ?? DEFAULT_AI_SOLVE_URL;
  const referer = options?.referer ?? DEFAULT_REFERER_LOGIN;
  const startedAt = Date.now();
  for (let i = 0; i < 3; i++) {
    if (Date.now() - startedAt > SOLVE_BUDGET_MS) {
      runtimeLogger.warn(
        "Captcha",
        `求解总时长超出预算（${SOLVE_BUDGET_MS / 1000}s），放弃后续重试`,
      );
      break;
    }
    try {
      const now = Date.now();
      runtimeLogger.info("Captcha", `第 ${i + 1}/3 次尝试: 获取验证码配置...`);
      const confUrl =
        baseUrl +
        "/get/conf?callback=cx_captcha_function&captchaId=" +
        captchaId +
        "&_=" +
        String(now);
      const confResp = await captchaFetch(confUrl, { referrer: referer });
      const confText = confResp.text;
      const confData = parseJSONP(confText);
      const t = confData.t as number;
      runtimeLogger.info("Captcha", `配置获取成功 t=${t}`);

      const captchaKey = CryptoJS.MD5(String(t) + uuid4()).toString();
      const token =
        CryptoJS.MD5(String(t) + captchaId + "slide" + captchaKey).toString() +
        ":" +
        String(Number(t) + 300000);
      const iv = CryptoJS.MD5(
        captchaId + "slide" + String(Date.now()) + uuid4(),
      ).toString();

      runtimeLogger.info("Captcha", "获取滑块图片...");
      const imgForm = new URLSearchParams({
        callback: "cx_captcha_function",
        captchaId,
        type: "slide",
        version: "1.1.20",
        captchaKey,
        token,
        referer,
        jcaptchaDefect: "1",
        iv,
        _: String(Date.now()),
      });
      const imgResp = await captchaFetch(baseUrl + "/get/verification/image", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        },
        body: imgForm.toString(),
        referrer: referer,
      });
      const imgText = imgResp.text;
      const imgData = parseJSONP(imgText);
      const vo = imgData.imageVerificationVo as
        | { shadeImage?: string; cutoutImage?: string }
        | undefined;
      if (!vo?.shadeImage || !vo?.cutoutImage) {
        runtimeLogger.warn("Captcha", "响应中缺少滑块图片，重试");
        continue;
      }
      runtimeLogger.info("Captcha", "图片获取成功，请求 AI 识别缺口...");

      const verifyToken = imgData.token as string;
      if (!verifyToken) {
        runtimeLogger.warn("Captcha", "响应中缺少验证 token，重试");
        continue;
      }

      const gap = await callCaptchaServer(
        vo.shadeImage,
        vo.cutoutImage,
        aiSolveUrl,
      );
      if (gap < 10) {
        runtimeLogger.warn("Captcha", `识别缺口过小 (${gap})，重试`);
        continue;
      }
      runtimeLogger.info("Captcha", `缺口 x=${gap}，提交验证...`);

      const checkParams = new URLSearchParams({
        callback: "cx_captcha_function",
        captchaId,
        type: "slide",
        token: verifyToken,
        textClickArr: '[{"x":' + String(gap) + "}]",
        coordinate: "[]",
        runEnv: "10",
        version: "1.1.20",
        t: "a",
        iv,
        _: String(Date.now()),
      });
      const checkResp = await captchaFetch(
        baseUrl + "/check/verification/result?" + checkParams.toString(),
        { referrer: referer },
      );
      const checkText = checkResp.text;
      const checkData = parseJSONP(checkText);
      runtimeLogger.info("Captcha", `校验响应: ${JSON.stringify(checkData)}`);

      if (checkData.error !== 0) {
        runtimeLogger.warn(
          "Captcha",
          `校验 error=${String(checkData.error)}，重试`,
        );
        continue;
      }
      if (
        checkData.result !== true &&
        checkData.code !== 0 &&
        checkData.code !== 200
      ) {
        runtimeLogger.warn(
          "Captcha",
          `校验 result=${String(checkData.result)}, code=${String(checkData.code)}，重试`,
        );
        continue;
      }

      let validate = "";
      try {
        if (checkData.extraData && typeof checkData.extraData === "string") {
          const ed = JSON.parse(checkData.extraData) as { validate?: string };
          if (ed.validate) validate = ed.validate;
        }
      } catch {
        const match = /"validate":"([^"]+)"/.exec(checkText);
        if (match) validate = match[1].replace(/\\/g, "");
      }
      runtimeLogger.info("Captcha", "验证码求解成功");
      return { success: true, validate };
    } catch (e) {
      runtimeLogger.warn("Captcha", `第 ${i + 1}/3 次尝试异常`, e);
    }
  }
  runtimeLogger.warn("Captcha", "3 次尝试均失败，回退无验证码登录");
  return { success: false };
}

/** 校验插件 options：captchaId 必填非空；baseUrl/aiSolveUrl/referer 若提供必须是字符串。 */
export function validateChaoxingOptions(options: CaptchaPluginOptions): void {
  const captchaId = options.captchaId;
  if (typeof captchaId !== "string" || captchaId.length === 0) {
    throw new ConfigError("超星滑块插件缺少必填参数 captchaId");
  }
  for (const key of ["baseUrl", "aiSolveUrl", "referer"] as const) {
    const value = options[key];
    if (value !== undefined && typeof value !== "string") {
      throw new ConfigError(`超星滑块参数 ${key} 必须是字符串`);
    }
  }
}

/** 超星滑块插件：封装超星 slide 协议，缺口识别走后端 AI。 */
export const chaoxingSlidePlugin: CaptchaPlugin = {
  id: "chaoxing-slide",
  name: "超星滑块验证码",
  description:
    "超星 slide 协议：get/conf → 取图 → 后端 AI 识别缺口 → 校验 → 提取 validate",
  validateOptions: validateChaoxingOptions,
  solve: async (options: CaptchaPluginOptions): Promise<CaptchaSolveResult> => {
    const result = await solveCaptcha({
      captchaId:
        typeof options.captchaId === "string" ? options.captchaId : undefined,
      baseUrl:
        typeof options.baseUrl === "string" ? options.baseUrl : undefined,
      aiSolveUrl:
        typeof options.aiSolveUrl === "string" ? options.aiSolveUrl : undefined,
      referer:
        typeof options.referer === "string" ? options.referer : undefined,
    });
    return { success: result.success, credential: result.validate };
  },
};

/* eslint-disable */
import { CAPTCHA_BASE, HBUT_BASE, SERVER_BASE } from "@/config/api";
import { ConfigError } from "@/service/adapter/errors";
import CryptoJS from "crypto-js";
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
  try {
    const res = await fetch(aiSolveUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shadeImage, cutoutImage }),
    });
    const data = (await res.json()) as {
      success: boolean;
      data?: { x?: number };
    };
    const x = data?.data?.x ?? 0;
    console.log("[captcha] server returned x:", x);
    return x;
  } catch (e) {
    console.warn("[captcha] server call failed:", e);
    return 0;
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
  for (let i = 0; i < 3; i++) {
    try {
      const now = Date.now();
      console.log(`[captcha] attempt ${i + 1}: fetching config...`);
      const confUrl =
        baseUrl +
        "/get/conf?callback=cx_captcha_function&captchaId=" +
        captchaId +
        "&_=" +
        String(now);
      const confResp = await fetch(confUrl, { credentials: "include" });
      const confText = await confResp.text();
      const confData = parseJSONP(confText);
      const t = confData.t as number;
      console.log(`[captcha] config fetched, t=${t}`);

      const captchaKey = CryptoJS.MD5(String(t) + uuid4()).toString();
      const token =
        CryptoJS.MD5(String(t) + captchaId + "slide" + captchaKey).toString() +
        ":" +
        String(Number(t) + 300000);
      const iv = CryptoJS.MD5(
        captchaId + "slide" + String(Date.now()) + uuid4(),
      ).toString();

      console.log("[captcha] fetching verification image...");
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
      const imgResp = await fetch(baseUrl + "/get/verification/image", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        },
        body: imgForm.toString(),
      });
      const imgText = await imgResp.text();
      const imgData = parseJSONP(imgText);
      const vo = imgData.imageVerificationVo as
        | { shadeImage?: string; cutoutImage?: string }
        | undefined;
      if (!vo?.shadeImage || !vo?.cutoutImage) {
        console.warn("[captcha] no shade/cutout images in response, retrying");
        continue;
      }
      console.log("[captcha] images received, calling server...");

      const verifyToken = imgData.token as string;
      if (!verifyToken) {
        console.warn("[captcha] no verify token, retrying");
        continue;
      }

      const gap = await callCaptchaServer(
        vo.shadeImage,
        vo.cutoutImage,
        aiSolveUrl,
      );
      if (gap < 10) {
        console.warn(`[captcha] gap too small (${gap}), retrying`);
        continue;
      }
      console.log(`[captcha] gap=${gap}, submitting verification...`);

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
      const checkResp = await fetch(
        baseUrl + "/check/verification/result?" + checkParams.toString(),
        {
          credentials: "include",
          headers: { Host: new URL(baseUrl).host, Referer: referer },
        },
      );
      const checkText = await checkResp.text();
      const checkData = parseJSONP(checkText);
      console.log(
        "[captcha] verification response:",
        JSON.stringify(checkData),
      );

      if (checkData.error !== 0) {
        console.warn(`[captcha] check error=${checkData.error}, retrying`);
        continue;
      }
      if (
        checkData.result !== true &&
        checkData.code !== 0 &&
        checkData.code !== 200
      ) {
        console.warn(
          `[captcha] check result=${checkData.result}, code=${checkData.code}, retrying`,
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
      console.log(`[captcha] success! validate=${validate}`);
      return { success: true, validate };
    } catch (e) {
      console.warn(`[captcha] attempt ${i + 1} exception:`, e);
    }
  }
  console.warn("[captcha] all 3 attempts failed");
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

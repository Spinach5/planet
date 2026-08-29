/**
 * 集中管理所有外部 URL，统一从环境变量读取。
 * 其他文件只需从此处导入，不要直接硬编码 URL 或单独读取 process.env。
 */

/** 后端服务器地址 */
export const SERVER_BASE =
  process.env.EXPO_PUBLIC_SERVER_BASE ?? "https://spinach.cc.cd";

export const REPO_ADDRESS = process.env.EXPO_PUBLIC_REPO_ADDRESS ?? "damn_2/planet";

/** 教务系统地址 */
export const HBUT_BASE =
  process.env.EXPO_PUBLIC_HBUT_BASE ?? "https://jwxt.hbut.edu.cn";

/** 学校官网地址 */
export const HBUT_WWW_BASE =
  process.env.EXPO_PUBLIC_HBUT_WWW_BASE ?? "https://www.hbut.edu.cn";

/** Gitee 基础地址 */
export const GITEE_BASE =
  process.env.EXPO_PUBLIC_GITEE_BASE ?? "https://gitee.com";

/** 超星验证码服务地址 */
export const CAPTCHA_BASE =
  process.env.EXPO_PUBLIC_CAPTCHA_BASE ??
  "https://captcha.chaoxing.com/captcha";

/** ISBN 查询服务地址 */
export const ISBN_BASE =
  process.env.EXPO_PUBLIC_ISBN_BASE ?? "https://data.isbn.work";

/** ISBN 查询 API Key */
export const ISBN_KEY = process.env.EXPO_PUBLIC_ISBN_KEY ?? "";

/** 天气 - IP 定位服务地址 */
export const WEATHER_IP_URL =
  process.env.EXPO_PUBLIC_WEATHER_IP_URL ?? "https://ipwho.is/";

/** 天气 - 反向地理编码服务地址 */
export const WEATHER_GEO_URL =
  process.env.EXPO_PUBLIC_WEATHER_GEO_URL ??
  "https://api.bigdatacloud.net/data/reverse-geocode-client";

/** 天气 - 预报 API 地址 */
export const WEATHER_API_URL =
  process.env.EXPO_PUBLIC_WEATHER_API_URL ??
  "https://api.open-meteo.com/v1/forecast";

/** 兼容旧代码的 API_BASE 结构 */
export const API_BASE = {
  hbut: HBUT_BASE,
};

/** 教务系统找回密码地址映射 */
export const UNIVERSITY_FORGOT_PASSWORD_URL: Record<string, string> = {
  湖北工业大学: `${HBUT_BASE}/admin/login`,
};

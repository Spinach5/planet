import CookieManager from "@react-native-cookies/cookies";
import axios from "axios";
import { HBUT_BASE } from "../config/api";

const createRequest = (baseURL: string) => {
  const instance = axios.create({
    baseURL,
    timeout: 15000,
    withCredentials: true,
    responseType: "text",
  });

  return instance;
};

export const hbutRequest = createRequest(HBUT_BASE);

// 设置教务系统请求的默认 Referer/Origin 头，
// 各 hubt service 文件无需再逐个重复设置。
hbutRequest.defaults.headers.common.Referer = HBUT_BASE;
hbutRequest.defaults.headers.common.Origin = HBUT_BASE;

export async function clearHbutCookies(): Promise<void> {
  try {
    await CookieManager.clearAll();
  } catch {
    // ignore
  }
}

export default createRequest("");

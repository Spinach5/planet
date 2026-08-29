import CookieManager from "@react-native-cookies/cookies";

/**
 * 清除原生 Cookie 存储（教务登录流程用）。
 * @react-native-cookies 仅支持 Android/iOS，web 端走 nativeCookies.web.ts。
 */
export async function clearNativeCookies(): Promise<void> {
  try {
    await CookieManager.clearAll();
  } catch {
    // ignore
  }
}

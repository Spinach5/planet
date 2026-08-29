/**
 * web 平台无原生 Cookie 存储（@react-native-cookies 不支持 web）。
 * 教务登录在 web 端走浏览器 Cookie 容器，无需清理。
 */
export async function clearNativeCookies(): Promise<void> {
  // no-op：web 平台无原生 Cookie 存储，无操作即成功
  await Promise.resolve();
}

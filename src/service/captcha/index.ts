/**
 * 可配置请求引擎 — 验证码求解插件统一导出。
 * 引擎/管线只从这里获取注册表 API 与类型；内置插件注册见 ./plugins/index.ts（组合根）。
 */
export {
  registerCaptchaPlugin,
  getCaptchaPlugin,
  hasCaptchaPlugin,
  listCaptchaPlugins,
} from "./registry";
export type {
  CaptchaPlugin,
  CaptchaPluginOptions,
  CaptchaSolveResult,
} from "./types";

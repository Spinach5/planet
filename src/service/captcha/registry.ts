/**
 * 可配置请求引擎 — 验证码求解插件注册表。
 * provider（插件名）→ CaptchaPlugin；由登录步骤 solveCaptcha 的 provider 字段引用。
 * 新验证码平台：实现一个 CaptchaPlugin 并 register 一行即可，类型/校验/编排零改动。
 */
import { ConfigError } from "@/service/adapter/errors";
import type { CaptchaPlugin } from "./types";

const plugins = new Map<string, CaptchaPlugin>();

/** 注册插件；重复 id 抛 ConfigError（防误覆盖）。 */
export function registerCaptchaPlugin(plugin: CaptchaPlugin): void {
  if (plugins.has(plugin.id)) {
    throw new ConfigError(`验证码插件重复注册: ${plugin.id}`);
  }
  plugins.set(plugin.id, plugin);
}

/** 按插件名取插件；未注册返回 undefined。 */
export function getCaptchaPlugin(id: string): CaptchaPlugin | undefined {
  return plugins.get(id);
}

export function hasCaptchaPlugin(id: string): boolean {
  return plugins.has(id);
}

/** 列出全部插件（调试/配置页展示用，可选）。 */
export function listCaptchaPlugins(): CaptchaPlugin[] {
  return [...plugins.values()];
}

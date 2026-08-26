/**
 * 可配置请求引擎 — 内置验证码插件注册（组合根）。
 * 集中注册代码层内置的验证码插件：provider（插件 id）→ 插件实现。
 * 新验证码平台：新增一个满足 CaptchaPlugin 签名的插件文件，在此注册一行，
 * 类型/校验/编排零改动；步骤的组合与参数仍由配置驱动。
 */
import { registerCaptchaPlugin } from "../registry";
import { chaoxingSlidePlugin } from "./chaoxing-slide";

registerCaptchaPlugin(chaoxingSlidePlugin);

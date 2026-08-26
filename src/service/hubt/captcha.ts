/**
 * @deprecated 旧硬编码登录回退路径（hubt/auth.ts）仍使用本 re-export；
 * 新代码请使用 @/service/captcha 插件体系（CaptchaPlugin / registerCaptchaPlugin）。
 */
export { solveCaptcha } from "@/service/captcha/plugins/chaoxing-slide";

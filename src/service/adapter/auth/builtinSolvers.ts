/**
 * 可配置请求引擎 — 内置验证码求解器注册（组合根）。
 * 集中注册代码层内置的验证码求解实现：provider 名 → 求解函数。
 * 新验证码协议族：新增一个满足 CaptchaSolver 签名的求解函数，在此注册一行，
 * 类型/校验/编排零改动；步骤的组合与参数仍由配置驱动。
 */
import { solveCaptcha } from "@/service/hubt/captcha";
import { registerCaptchaSolver } from "./LoginPipeline";

registerCaptchaSolver("chaoxing-slide", solveCaptcha);

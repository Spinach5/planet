/**
 * 可配置请求引擎 — 验证码/滑块求解插件契约。
 * 人机验证求解被抽象为插件：公共层只知道「provider（插件名）+ options（透传对象）+ credential（凭证）」，
 * 协议算法与参数形状全部由插件自行实现与校验。
 * 详见 docs/superpowers/specs/2026-08-26-captcha-solver-plugin-architecture.md。
 */

/** 插件求解输入：自由形态配置对象，从登录步骤 options 透传，由插件 validateOptions 自行校验 */
export type CaptchaPluginOptions = Record<string, unknown>;

/** 插件求解结果 */
export interface CaptchaSolveResult {
  success: boolean;
  /** 求解成功时的人机验证凭证（如超星的 validate），写入登录上下文供表单引用 */
  credential?: string;
}

/** 人机验证求解插件（仅负责「验证码/滑块求解」并输出凭证；其它登录保护走 step op） */
export interface CaptchaPlugin {
  /** 插件唯一标识，配置文件 solveCaptcha.provider 引用此值 */
  id: string;
  /** 展示名（日志/文档用） */
  name: string;
  /** 描述 */
  description?: string;
  /** 运行时校验 options；非法时抛 ConfigError（缺省不校验） */
  validateOptions?: (options: CaptchaPluginOptions) => void;
  /** 求解：执行协议流程并返回凭证；求解失败返回 { success:false }（不抛异常，由执行器按 optional 处理） */
  solve: (options: CaptchaPluginOptions) => Promise<CaptchaSolveResult>;
}

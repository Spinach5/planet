/**
 * 服务门面层（L2）— 登录认证。
 * 认证委托引擎的 CookieSessionAuth（按激活配置执行登录），签名与旧 login.ts 一致。
 * 未激活配置时直接返回「请先导入配置文件」（code: no-config），不发任何网络请求。
 */
import { CookieSessionAuth } from "@/service/adapter";
import { configManager } from "@/service/adapter/config/ConfigManager";
import { getXhid as engineGetXhid } from "./StuInfoService";
import { getStuInfo } from "./StuInfoService";
import userManager from "@/service/userInfo";
import { runtimeLogger } from "@/utils/runtimeLogger";

export interface LoginResult {
  success: boolean;
  message: string;
  /** 错误类别：no-config（未激活配置，需引导导入）| auth-failed（认证失败）| undefined */
  code?: "no-config" | "auth-failed";
}

/**
 * 完整登录流程：
 * 1) 未配置守卫：无激活配置时直接返回「请先导入配置文件」，不发任何请求。
 * 2) CookieSessionAuth（清 Cookie → 按配置 RSA 加密 → 滑块验证码 → 302/业务码判定）
 * 3) 拉取 xhid / 学生信息 → 写入 userManager（university/schoolId 取自激活配置）。
 */
export async function login(stuID: string, password: string): Promise<LoginResult> {
  // 未配置守卫：无激活配置 → 直接返回明确提示，不发任何请求
  if (!configManager.hasActive()) {
    return { success: false, code: "no-config", message: "请先导入配置文件" };
  }

  const school = configManager.getActive();
  const auth = new CookieSessionAuth();

  try {
    await auth.authenticate({ username: stuID, password });
  } catch (error) {
    return {
      success: false,
      code: "auth-failed",
      message: error instanceof Error ? error.message : "登录失败",
    };
  }

  try {
    runtimeLogger.info("Login", "正在获取学籍标识...");
    const xhid = await engineGetXhid();
    runtimeLogger.info("Login", `获取学籍标识成功: ${xhid}`);

    runtimeLogger.info("Login", "正在获取学生信息...");
    const stuInfo = await getStuInfo();
    runtimeLogger.info("Login", "获取学生信息成功");

    userManager.stuId = stuID;
    userManager.password = password;
    userManager.isLoggedIn = true;
    userManager.xhid = xhid;

    userManager.realName = stuInfo.realName;
    userManager.college = stuInfo.college;
    userManager.majority = stuInfo.majority;
    userManager.class = stuInfo.class;
    userManager.grade = stuInfo.grade;
    userManager.university = school.name;
    userManager.schoolId = school.schoolId;

    await userManager.saveToCache();
    return { success: true, message: "登录成功" };
  } catch (error) {
    runtimeLogger.error("Login", "登录后续流程失败", error);
    // 认证成功（Cookie 已设置）但 xhid/学生信息拉取失败——凭据正确，标记已登录
    userManager.stuId = stuID;
    userManager.password = password;
    userManager.isLoggedIn = true;
    userManager.university = school.name;
    userManager.schoolId = school.schoolId;
    await userManager.saveToCache();
    return { success: true, message: "登录成功（部分信息获取失败）" };
  }
}

/** 会话清理委托引擎认证策略。 */
export async function clearSession(): Promise<void> {
  const auth = new CookieSessionAuth();
  await auth.clearSession();
}

export const AuthService = {
  login,
  clearSession,
};

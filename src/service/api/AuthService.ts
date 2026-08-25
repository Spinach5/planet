/**
 * 服务门面层（L2）— 登录认证。
 * 认证委托引擎的 CookieSessionAuth（复用现有 auth 流程），签名与旧 login.ts 一致。
 */
import { CookieSessionAuth } from "@/service/adapter";
import { getXhid as engineGetXhid } from "./StuInfoService";
import { getStuInfo } from "./StuInfoService";
import userManager from "@/service/userInfo";
import { runtimeLogger } from "@/utils/runtimeLogger";

export interface LoginResult {
  success: boolean;
  message: string;
}

/**
 * 完整登录流程：CookieSessionAuth（清 Cookie → RSA 加密 → 滑块验证码 → 302 判定）
 * → 拉取 xhid / 学生信息 → 写入 userManager。
 */
export async function login(stuID: string, password: string): Promise<LoginResult> {
  const auth = new CookieSessionAuth();

  try {
    await auth.authenticate({ username: stuID, password });
  } catch (error) {
    return {
      success: false,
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
    userManager.university = "湖北工业大学";

    await userManager.saveToCache();
    return { success: true, message: "登录成功" };
  } catch (error) {
    runtimeLogger.error("Login", "登录后续流程失败", error);
    // 认证成功（Cookie 已设置）但 xhid/学生信息拉取失败——凭据正确，标记已登录
    userManager.stuId = stuID;
    userManager.password = password;
    userManager.isLoggedIn = true;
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

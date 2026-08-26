/**
 * 可配置请求引擎 — 启动初始化。
 * 恢复上次激活的配置源（active_source_id），保证重启后 configManager.hasActive() 仍为真
 * （否则登录守卫会把已配置用户误判为未配置用户）。
 * 本地导入源（url === ''）无需联网即可恢复；URL 源优先用已保存的 schoolConfig。
 */
import { configSourceManager } from "./ConfigSourceManager";
import { runtimeLogger } from "@/utils/runtimeLogger";

/** 恢复上次激活的配置源：ensureLoaded → 读 active_source_id → activateSource。 */
export async function restoreActiveSource(): Promise<void> {
  await configSourceManager.ensureLoaded();
  const activeId = await configSourceManager.getActiveSourceId();
  if (!activeId) return;
  try {
    await configSourceManager.activateSource(activeId);
    runtimeLogger.info("Config", `启动恢复激活配置源: ${activeId}`);
  } catch (error) {
    runtimeLogger.warn("Config", "恢复激活配置源失败", error);
  }
}

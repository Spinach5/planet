/**
 * 服务门面层（L2）— 课表。
 * 对页面暴露与旧 src/service/hubt/AllSchedule.ts 完全一致的签名（含 boolean 重载），页面层零改动。
 */
import { endpointExecutor } from "@/service/adapter";
import type { CourseCleaned } from "@/utils/hbut/courseHelper";

/**
 * 获取课表。兼容两种调用风格：
 * - getAllSchedule(semester)
 * - getAllSchedule(forceRefresh, semester)
 */
export async function getAllSchedule(
  forceRefreshOrSemester?: boolean | string,
  semester?: string,
): Promise<CourseCleaned[]> {
  let forceRefresh: boolean;
  let effectiveSemester: string;
  if (typeof forceRefreshOrSemester === "boolean") {
    forceRefresh = forceRefreshOrSemester;
    effectiveSemester = semester ?? "";
  } else {
    forceRefresh = false;
    effectiveSemester = forceRefreshOrSemester ?? "";
  }

  const result = await endpointExecutor.execute(
    "schedule",
    { semester: effectiveSemester },
    { forceRefresh },
  );
  return (result ?? []) as CourseCleaned[];
}

export type { CourseCleaned };

/**
 * 课表 JSON 导出（Specs §6.4）。
 * 按学期导出 → 组装版本化 JSON（不带内部 id）→ 写缓存文件 → 系统分享。
 * Web 端 Sharing 不可用，降级为复制 JSON 到剪贴板。
 */
import * as Clipboard from "expo-clipboard";
import * as FileSystem from "expo-file-system";
import { Platform } from "react-native";
import * as Sharing from "expo-sharing";

import { runtimeLogger } from "@/utils/runtimeLogger";

import { scheduleStore } from "./store";
import type { LocalCourse, LocalSemester, PeriodSetting, ScheduleFile } from "./types";

export interface ExportResult {
  fileName: string;
  /** Web 端降级：已复制到剪贴板 */
  copied: boolean;
}

/** 组装导出 JSON（不含内部 id，保证可再导入） */
export function buildScheduleFile(
  semester: LocalSemester,
  periods: PeriodSetting[],
  courses: LocalCourse[],
): ScheduleFile {
  return {
    formatVersion: 1,
    type: "planet-schedule",
    exportedAt: new Date().toISOString(),
    semester: {
      name: semester.name,
      startDate: semester.startDate,
      totalWeeks: semester.totalWeeks,
    },
    periods: [...periods]
      .sort((a, b) => a.index - b.index)
      .map((p) => ({
        index: p.index,
        startTime: p.startTime,
        endTime: p.endTime,
      })),
    courses: courses.map((c) => ({
      name: c.name,
      teacher: c.teacher,
      location: c.location,
      dayOfWeek: c.dayOfWeek,
      periods: [...c.periods].sort((a, b) => a - b),
      weeks: [...c.weeks].sort((a, b) => a - b),
      ...(c.remark ? { remark: c.remark } : {}),
      ...(c.color ? { color: c.color } : {}),
    })),
  };
}

function safeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|\s]+/g, "-").replace(/^-+|-+$/g, "");
}

/** 导出指定学期；成功后唤起系统分享（Web 降级为剪贴板复制） */
export async function exportSemester(semesterId: string): Promise<ExportResult> {
  const semester = (await scheduleStore.listSemesters()).find(
    (s) => s.id === semesterId,
  );
  if (!semester) throw new Error("学期不存在");

  const [periods, courses] = await Promise.all([
    scheduleStore.getPeriods(semesterId),
    scheduleStore.listCourses(semesterId),
  ]);

  const json = JSON.stringify(
    buildScheduleFile(semester, periods, courses),
    null,
    2,
  );
  const fileName = `schedule-${safeFileName(semester.name) || "export"}.json`;

  if (Platform.OS === "web") {
    await Clipboard.setStringAsync(json);
    runtimeLogger.info("ScheduleExporter", `Web 导出: ${fileName} 已复制到剪贴板`);
    return { fileName, copied: true };
  }

  const file = new FileSystem.File(FileSystem.Paths.cache, fileName);
  if (file.exists) file.delete();
  file.write(json);

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("当前设备不支持分享，无法导出文件");
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: "application/json",
    dialogTitle: "导出课表",
  });

  runtimeLogger.info("ScheduleExporter", `导出完成: ${fileName}`);
  return { fileName, copied: false };
}

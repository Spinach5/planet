/**
 * 教务课表 → 本地课表 转换导入（Specs §6.5）。
 * 「jwxt 只读、local 可编辑」的桥梁：教务课表导入本地后即可编辑、导出。
 */
import type { CourseCleaned } from "@/utils/hbut/courseHelper";
import type { ClassTime } from "@/utils/hbut/timeHelper";
import { runtimeLogger } from "@/utils/runtimeLogger";

import { scheduleStore } from "./store";
import type { LocalSemester } from "./types";

export interface JwxtImportInput {
  /** 学期名，如 "2025-2026-2" */
  semesterName: string;
  /** 学期第 1 周周一，"YYYY-MM-DD" */
  startDate: string;
  /** 总周数 */
  totalWeeks: number;
  courses: CourseCleaned[];
  timeTable: ClassTime[];
}

export interface JwxtImportResult {
  semester: LocalSemester;
  /** 是否合并到已有学期 */
  merged: boolean;
}

/**
 * 由学期名与第 1 周日期范围（"MM.DD-MM.DD"）推导起始日期年份：
 * "2025-2026-1"（秋季）起始年在前段；"2025-2026-2"（春季）起始年在后段。
 * 无法解析时回退当前年份。
 */
export function deriveStartDate(
  semesterName: string,
  firstWeekRqfw?: string,
): string {
  const now = new Date();
  let year = now.getFullYear();
  const nameMatch = /^(\d{4})-(\d{4})-(\d)$/.exec(semesterName);
  if (nameMatch) {
    const firstYear = Number.parseInt(nameMatch[1], 10);
    const sem = Number.parseInt(nameMatch[3], 10);
    year = sem === 2 ? firstYear + 1 : firstYear;
  }
  if (firstWeekRqfw) {
    const [startStr] = firstWeekRqfw.split("-");
    const parts = startStr.split(".");
    if (parts.length >= 2) {
      const month = Number.parseInt(parts[0], 10);
      const day = Number.parseInt(parts[1], 10);
      if (
        Number.isInteger(month) &&
        Number.isInteger(day) &&
        month >= 1 &&
        month <= 12 &&
        day >= 1 &&
        day <= 31
      ) {
        // 校正：若按推导年份得到的日期在未来的下一年/过去太远，则以合理年份为准
        const candidate = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        const candidateTime = new Date(`${candidate}T00:00:00`).getTime();
        const nowTime = now.getTime();
        // 学期开始一般在过去 8 个月内或未来 2 个月内
        if (Math.abs(nowTime - candidateTime) < 250 * 24 * 3600 * 1000) {
          return candidate;
        }
        // 尝试 ±1 年
        for (const dy of [-1, 1]) {
          const alt = `${year + dy}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const altTime = new Date(`${alt}T00:00:00`).getTime();
          if (Math.abs(nowTime - altTime) < 250 * 24 * 3600 * 1000) {
            return alt;
          }
        }
        return candidate;
      }
    }
  }
  return `${year}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** 把教务课表落为本地学期；同名学期合并覆盖（复用其 id） */
export async function importFromJwxt(
  input: JwxtImportInput,
): Promise<JwxtImportResult> {
  if (input.totalWeeks < 1 || input.totalWeeks > 60) {
    throw new Error("学期总周数非法，无法导入");
  }

  const existing = (await scheduleStore.listSemesters()).find(
    (s) => s.name === input.semesterName,
  );

  const semester = await scheduleStore.upsertSemesterDocument(
    {
      name: input.semesterName,
      startDate: input.startDate,
      totalWeeks: input.totalWeeks,
      ...(existing ? { id: existing.id } : {}),
    },
    input.timeTable.map((t) => ({
      index: Number.parseInt(t.jc, 10),
      startTime: t.startTime,
      endTime: t.endTime,
    })),
    input.courses.map((c) => ({
      name: c.kcmc,
      teacher: c.tmc,
      location: c.croommc,
      dayOfWeek: Number.parseInt(c.xingqi, 10),
      periods: [...c.djc].sort((a, b) => a - b),
      weeks: [...c.zcstr].sort((a, b) => a - b),
    })),
  );

  runtimeLogger.info(
    "JwxtImporter",
    `教务课表导入本地完成: ${semester.name}, ${input.courses.length} 门课程, ${existing ? "合并" : "新建"}`,
  );
  return { semester, merged: Boolean(existing) };
}

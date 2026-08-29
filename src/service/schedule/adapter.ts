/**
 * 数据源适配器（Specs §4.2 / §3.3）。
 * jwxt（CourseCleaned/ClassTime）与 local（LocalCourse/PeriodSetting）
 * 双向映射到统一渲染模型 ScheduleCourse。
 */
import type { CourseCleaned } from "@/utils/hbut/courseHelper";
import type { ClassTime } from "@/utils/hbut/timeHelper";

import type {
  LocalCourse,
  PeriodSetting,
  ScheduleCourse,
} from "./types";

/** ClassTime[] → PeriodSetting[]（教务 → 本地） */
export function classTimesToPeriodSettings(
  timeTable: ClassTime[],
): PeriodSetting[] {
  return timeTable
    .map((t) => ({
      index: Number.parseInt(t.jc, 10),
      startTime: t.startTime,
      endTime: t.endTime,
    }))
    .filter((p) => Number.isInteger(p.index) && p.index > 0)
    .sort((a, b) => a.index - b.index);
}

/** PeriodSetting[] → ClassTime[]（本地 → 渲染时间轴） */
export function periodSettingsToClassTimes(
  periods: PeriodSetting[],
): ClassTime[] {
  return [...periods]
    .sort((a, b) => a.index - b.index)
    .map((p) => ({
      jc: String(p.index),
      startTime: p.startTime,
      endTime: p.endTime,
    }));
}

/** LocalCourse → ScheduleCourse（local 源） */
export function localCourseToScheduleCourse(
  course: LocalCourse,
): ScheduleCourse {
  return {
    id: course.id,
    semesterId: course.semesterId,
    source: "local",
    name: course.name,
    teacher: course.teacher,
    location: course.location,
    dayOfWeek: course.dayOfWeek,
    periods: [...course.periods].sort((a, b) => a - b),
    weeks: [...course.weeks].sort((a, b) => a - b),
    editable: true,
    localCourseId: course.id,
    color: course.color,
    remark: course.remark,
  };
}

/** CourseCleaned → ScheduleCourse（jwxt 源，只读） */
export function courseCleanedToScheduleCourse(
  course: CourseCleaned,
  semesterId: string,
): ScheduleCourse {
  return {
    id: `jwxt_${course.kcmc}_${course.xingqi}_${course.djc.join("-")}_${course.zcstr.join("-")}`,
    semesterId,
    source: "jwxt",
    name: course.kcmc,
    teacher: course.tmc,
    location: course.croommc,
    dayOfWeek: Number.parseInt(course.xingqi, 10),
    periods: [...course.djc],
    weeks: [...course.zcstr],
    editable: false,
    extra: {
      kcxz: course.kcxz,
      xf: course.xf,
      jxbzc: course.jxbzc,
    },
  };
}

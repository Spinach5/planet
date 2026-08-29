/**
 * 本地课表校验（Specs §4.3 / §6.2）。
 * 所有校验返回结构化字段错误 { field, message }[]，不合法即给出字段级提示。
 */
import type {
    LocalCourse,
    LocalSemester,
    PeriodSetting,
    ScheduleFile,
} from "./types";

export interface FieldError {
  field: string;
  message: string;
}

/** 携带字段级错误列表的校验异常 */
export class ScheduleValidationError extends Error {
  readonly errors: FieldError[];

  constructor(errors: FieldError[]) {
    super(errors.map((e) => e.message).join("；"));
    this.name = "ScheduleValidationError";
    this.errors = errors;
  }
}

export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateStr(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00`);
  return !Number.isNaN(date.getTime());
}

function isInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

function isAscendingInts(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((v) => isInt(v) && v > 0) &&
    value.every((v, i) => i === 0 || v > value[i - 1])
  );
}

/** 窄化 number，非法即抛校验异常 */
function asNumber(value: unknown, message: string): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  throw new ScheduleValidationError([{ field: "number", message }]);
}

/** 窄化正整数数组；容忍乱序/重复（导入时归一为升序去重），非法即抛校验异常 */
function asPositiveInts(value: unknown, message: string): number[] {
  if (Array.isArray(value) && value.every((v) => isInt(v) && v > 0)) {
    return Array.from(new Set(value as number[])).sort((a, b) => a - b);
  }
  throw new ScheduleValidationError([{ field: "number", message }]);
}

/** 学期输入校验（§4.3） */
export function validateSemesterInput(input: {
  name: string;
  startDate: string;
  totalWeeks: number;
}): FieldError[] {
  const errors: FieldError[] = [];
  if (!input.name.trim()) {
    errors.push({ field: "name", message: "学期名称不能为空" });
  }
  if (!isValidDateStr(input.startDate)) {
    errors.push({
      field: "startDate",
      message: "起始日期格式应为 YYYY-MM-DD",
    });
  }
  if (
    !isInt(input.totalWeeks) ||
    input.totalWeeks < 1 ||
    input.totalWeeks > 60
  ) {
    errors.push({ field: "totalWeeks", message: "总周数应为 1-60 的整数" });
  }
  return errors;
}

/** 节次表校验：index 唯一、时间格式合法且 startTime < endTime（§4.3 / §7.5） */
export function validatePeriods(periods: PeriodSetting[]): FieldError[] {
  const errors: FieldError[] = [];
  if (periods.length === 0) {
    errors.push({ field: "periods", message: "节次表为空，至少需要 1 节" });
    return errors;
  }
  const seen = new Set<number>();
  for (const period of periods) {
    if (!isInt(period.index) || period.index < 1) {
      errors.push({
        field: "periods",
        message: `节次序号非法：${String(period.index)}`,
      });
      continue;
    }
    if (seen.has(period.index)) {
      errors.push({
        field: "periods",
        message: `节次表存在重复的节次：${period.index}`,
      });
    }
    seen.add(period.index);
    if (
      !TIME_PATTERN.test(period.startTime) ||
      !TIME_PATTERN.test(period.endTime)
    ) {
      errors.push({
        field: "periods",
        message: `第 ${period.index} 节时间格式应为 HH:mm`,
      });
    } else if (period.startTime >= period.endTime) {
      errors.push({
        field: "periods",
        message: `第 ${period.index} 节开始时间需早于结束时间`,
      });
    }
  }
  // index 应从 1 开始连续（§4.3：至少唯一、升序；这里取严格连续）
  const sorted = [...seen].sort((a, b) => a - b);
  sorted.forEach((index, i) => {
    if (index !== i + 1) {
      errors.push({
        field: "periods",
        message: `节次序号应从 1 开始连续，当前缺少第 ${i + 1} 节`,
      });
    }
  });
  return errors;
}

/** 课程输入校验：节次/周次须落在学期节次表与总周数范围内（§4.3） */
export function validateCourseInput(
  input: Pick<LocalCourse, "name" | "dayOfWeek" | "periods" | "weeks">,
  context: { periods: PeriodSetting[]; totalWeeks: number },
): FieldError[] {
  const errors: FieldError[] = [];
  if (!input.name.trim()) {
    errors.push({ field: "name", message: "课程名称不能为空" });
  }
  if (!isInt(input.dayOfWeek) || input.dayOfWeek < 1 || input.dayOfWeek > 7) {
    errors.push({ field: "dayOfWeek", message: "星期非法（应为 1-7）" });
  }
  const periodIndexes = new Set(context.periods.map((p) => p.index));
  if (!isAscendingInts(input.periods)) {
    errors.push({
      field: "periods",
      message: "节次不能为空，且须为升序正整数",
    });
  } else {
    for (const p of input.periods) {
      if (!periodIndexes.has(p)) {
        errors.push({
          field: "periods",
          message: `节次 ${p} 不在节次表内`,
        });
      }
    }
  }
  if (
    !isAscendingInts(input.weeks) ||
    (input.weeks.length > 0 && input.weeks.some((w) => w > context.totalWeeks))
  ) {
    errors.push({
      field: "weeks",
      message: `周次不能为空，且须在 1-${context.totalWeeks} 范围内`,
    });
  }
  return errors;
}

/** 确保对象为 Record<string, unknown>，否则抛缺字段错误 */
function asRecord(value: unknown, field: string): Record<string, unknown> {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  throw new ScheduleValidationError([
    { field, message: `文件缺少必要字段：${field}` },
  ]);
}

function requireFields(obj: Record<string, unknown>, fields: string[]): void {
  const missing = fields.filter((f) => obj[f] === undefined || obj[f] === null);
  if (missing.length > 0) {
    throw new ScheduleValidationError(
      missing.map((f) => ({ field: f, message: `文件缺少必要字段：${f}` })),
    );
  }
}

/** 课表 JSON 文件校验（§6.1 / §6.2），失败抛 ScheduleValidationError */
export function validateScheduleJson(raw: unknown): ScheduleFile {
  const root = asRecord(raw, "formatVersion");

  // formatVersion
  const version = root.formatVersion;
  if (typeof version !== "number" || !Number.isInteger(version)) {
    throw new ScheduleValidationError([
      { field: "formatVersion", message: "不支持的课表文件版本：未知" },
    ]);
  }
  if (version > 1) {
    throw new ScheduleValidationError([
      {
        field: "formatVersion",
        message: `不支持的课表文件版本：${version}`,
      },
    ]);
  }

  // type
  if (root.type !== "planet-schedule") {
    throw new ScheduleValidationError([
      { field: "type", message: "这不是 Planet 课表文件" },
    ]);
  }

  requireFields(root, ["semester", "periods", "courses"]);

  // semester
  const semRaw = asRecord(root.semester, "semester");
  requireFields(semRaw, ["name", "startDate", "totalWeeks"]);
  const totalWeeks = asNumber(semRaw.totalWeeks, "总周数应为 1-60 的整数");
  const semester = {
    name: String(semRaw.name),
    startDate: String(semRaw.startDate),
    totalWeeks,
  };
  const semesterErrors = validateSemesterInput(semester);
  if (semesterErrors.length > 0) {
    throw new ScheduleValidationError(semesterErrors);
  }

  // periods
  if (!Array.isArray(root.periods)) {
    throw new ScheduleValidationError([
      { field: "periods", message: "文件缺少必要字段：periods" },
    ]);
  }
  const periods: PeriodSetting[] = [];
  for (const item of root.periods) {
    const p = asRecord(item, "periods");
    requireFields(p, ["index", "startTime", "endTime"]);
    periods.push({
      index: asNumber(p.index, "节次序号应为正整数"),
      startTime: String(p.startTime),
      endTime: String(p.endTime),
    });
  }
  const periodErrors = validatePeriods(periods);
  if (periodErrors.length > 0) {
    throw new ScheduleValidationError(periodErrors);
  }

  // courses
  if (!Array.isArray(root.courses)) {
    throw new ScheduleValidationError([
      { field: "courses", message: "文件缺少必要字段：courses" },
    ]);
  }
  const validIndexes = new Set(periods.map((p) => p.index));
  const courses: ScheduleFile["courses"] = [];
  for (const [i, item] of root.courses.entries()) {
    const c = asRecord(item, "courses");
    requireFields(c, ["name", "dayOfWeek", "periods", "weeks"]);
    const errors: FieldError[] = [];
    const dayOfWeek = asNumber(
      c.dayOfWeek,
      `第 ${i + 1} 门课程 星期 非法（应为 1-7）`,
    );
    if (dayOfWeek < 1 || dayOfWeek > 7) {
      errors.push({
        field: "dayOfWeek",
        message: `第 ${i + 1} 门课程 星期 非法（应为 1-7）`,
      });
    }
    const coursePeriods = asPositiveInts(
      c.periods,
      `第 ${i + 1} 门课程 节次 不能为空，且须为正整数`,
    );
    for (const p of coursePeriods) {
      if (!validIndexes.has(p)) {
        errors.push({
          field: "periods",
          message: `第 ${i + 1} 门课程的节次 ${p} 不在节次表内`,
        });
      }
    }
    const courseWeeks = asPositiveInts(
      c.weeks,
      `第 ${i + 1} 门课程 周次 不能为空，且须为正整数`,
    );
    for (const w of courseWeeks) {
      if (w > totalWeeks) {
        errors.push({
          field: "weeks",
          message: `第 ${i + 1} 门课程周次 ${w} 超出总周数 ${totalWeeks}`,
        });
      }
    }
    if (errors.length > 0) {
      throw new ScheduleValidationError(errors);
    }
    courses.push({
      name: String(c.name),
      teacher: typeof c.teacher === "string" ? c.teacher : "",
      location: typeof c.location === "string" ? c.location : "",
      dayOfWeek,
      periods: coursePeriods,
      weeks: courseWeeks,
      ...(typeof c.remark === "string" ? { remark: c.remark } : {}),
      ...(typeof c.color === "string" ? { color: c.color } : {}),
    });
  }

  return {
    formatVersion: 1,
    type: "planet-schedule",
    exportedAt: typeof root.exportedAt === "string" ? root.exportedAt : "",
    semester,
    periods,
    courses,
  };
}

/** 学期名查重辅助：导入匹配已有学期（§6.3） */
export function findSemesterByName(
  semesters: LocalSemester[],
  name: string,
): LocalSemester | undefined {
  return semesters.find((s) => s.name === name);
}

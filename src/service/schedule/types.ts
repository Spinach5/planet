/**
 * 本地课表领域模型（Specs: 2026-08-29-course-offline-and-management §4）
 *
 * - LocalSemester / PeriodSetting / LocalCourse / ScheduleDocument：本地仓库（AsyncStorage 单文档）
 * - ScheduleCourse：统一渲染模型，jwxt 与 local 两个源都归一成它再交给网格渲染
 */

/** 学期（本地） */
export interface LocalSemester {
  /** "sem_<random>"，见 id.ts */
  id: string;
  /** 如 "2025-2026-2"，自由文本 */
  name: string;
  /** "YYYY-MM-DD"：学期第 1 周周一 */
  startDate: string;
  /** 总周数，[1, 60] */
  totalWeeks: number;
  /** ISO 时间戳 */
  createdAt: string;
  /** ISO 时间戳 */
  updatedAt: string;
}

/** 节次设置 */
export interface PeriodSetting {
  /** 第几节，从 1 开始 */
  index: number;
  /** "HH:mm" 24 小时制 */
  startTime: string;
  /** "HH:mm" 24 小时制 */
  endTime: string;
}

/** 课程（本地） */
export interface LocalCourse {
  /** "crs_<random>"，见 id.ts */
  id: string;
  /** 关联 LocalSemester.id */
  semesterId: string;
  name: string;
  teacher: string;
  location: string;
  /** 1-7（周一~周日） */
  dayOfWeek: number;
  /** 占用的节次，升序（支持连堂） */
  periods: number[];
  /** 上课周次，升序 */
  weeks: number[];
  /** 备注（可选） */
  remark?: string;
  /** 可选自定义颜色；缺省按课程名 hash 生成 */
  color?: string;
}

/** 本地仓库文档（AsyncStorage 单文档，键 planet.schedule.v1） */
export interface ScheduleDocument {
  version: 1;
  semesters: LocalSemester[];
  /** semesterId -> 节次表（按 index 升序） */
  periods: Record<string, PeriodSetting[]>;
  /** semesterId -> 课程 */
  courses: Record<string, LocalCourse[]>;
}

/** 数据源类型 */
export type ScheduleSource = "jwxt" | "local";

/** 统一渲染模型（两个源都归一成它） */
export interface ScheduleCourse {
  id: string;
  semesterId: string;
  source: ScheduleSource;
  name: string;
  teacher: string;
  location: string;
  /** 1-7 */
  dayOfWeek: number;
  /** 节次，升序 */
  periods: number[];
  /** 周次，升序 */
  weeks: number[];
  /** local=true；jwxt=false */
  editable: boolean;
  /** 本地课程 id（编辑跳转用，仅 local 源） */
  localCourseId?: string;
  /** 本地课程自定义颜色（仅 local 源） */
  color?: string;
  /** 教务专属字段（kcxz/xf 等），仅 jwxt 源填充 */
  extra?: ScheduleCourseExtra;
  /** 备注（仅 local 源） */
  remark?: string;
}

/** jwxt 源额外展示字段（课程性质/学分/教学班组成），详情弹窗用 */
export interface ScheduleCourseExtra {
  kcxz?: string;
  xf?: string;
  jxbzc?: string;
}

/** 课表 JSON 文件（§6.1 版本化格式），单文件 = 单学期 */
export interface ScheduleFile {
  formatVersion: 1;
  type: "planet-schedule";
  exportedAt: string;
  semester: {
    name: string;
    startDate: string;
    totalWeeks: number;
  };
  periods: Array<{
    index: number;
    startTime: string;
    endTime: string;
  }>;
  courses: Array<{
    name: string;
    teacher: string;
    location: string;
    dayOfWeek: number;
    periods: number[];
    weeks: number[];
    remark?: string;
    color?: string;
  }>;
}

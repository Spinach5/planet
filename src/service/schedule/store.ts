/**
 * 本地课表仓库 ScheduleStore（Specs §5）。
 * AsyncStorage 单文档（planet.schedule.v1），管理「学期 / 节次表 / 课程」三层数据。
 * 单文档让整学期的导入/导出/删除在一次读写内原子完成，避免多键写一半产生孤儿数据。
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

import { runtimeLogger } from "@/utils/runtimeLogger";

import { generateId } from "./id";
import type {
    LocalCourse,
    LocalSemester,
    PeriodSetting,
    ScheduleDocument,
} from "./types";
import {
    ScheduleValidationError,
    validateCourseInput,
    validatePeriods,
    validateSemesterInput,
} from "./validate";

const STORE_KEY = "planet.schedule.v1";

/**
 * 跨页面导航信号：向导等入口创建学期后写入，课表页 focus 时优先选中并清空。
 * 避免引入全局状态库（Specs §7.4「完成后切到该学期」）。
 */
export const pendingSelection: { semesterId: string | null } = {
  semesterId: null,
};

function emptyDocument(): ScheduleDocument {
  return { version: 1, semesters: [], periods: {}, courses: {} };
}

function nowIso(): string {
  return new Date().toISOString();
}

class ScheduleStore {
  private doc: ScheduleDocument | null = null;
  private loadPromise: Promise<ScheduleDocument> | null = null;

  /** 读取仓库文档；缺失返回空文档，JSON 损坏时记录日志并返回空文档（不崩溃） */
  async load(): Promise<ScheduleDocument> {
    if (this.doc) return this.doc;
    this.loadPromise ??= this.readFromStorage();
    return this.loadPromise;
  }

  private async readFromStorage(): Promise<ScheduleDocument> {
    try {
      const raw = await AsyncStorage.getItem(STORE_KEY);
      if (!raw) {
        this.doc = emptyDocument();
        return this.doc;
      }
      const parsed = JSON.parse(raw) as Partial<ScheduleDocument> | null;
      if (parsed?.version === 1 && Array.isArray(parsed.semesters)) {
        this.doc = {
          version: 1,
          semesters: parsed.semesters,
          periods: parsed.periods ?? {},
          courses: parsed.courses ?? {},
        };
      } else {
        runtimeLogger.warn("ScheduleStore", "课表文档格式异常，按空文档处理");
        this.doc = emptyDocument();
      }
    } catch (err) {
      runtimeLogger.error(
        "ScheduleStore",
        "读取本地课表失败，按空文档处理",
        err,
      );
      this.doc = emptyDocument();
    }
    return this.doc;
  }

  /** 原子写回（单文档整体写入） */
  private async persist(): Promise<void> {
    if (!this.doc) return;
    try {
      await AsyncStorage.setItem(STORE_KEY, JSON.stringify(this.doc));
    } catch (err) {
      runtimeLogger.error("ScheduleStore", "写入本地课表失败", err);
      throw err instanceof Error ? err : new Error("保存课表失败");
    }
  }

  // ─── 学期 ───────────────────────────────────────────────────

  async listSemesters(): Promise<LocalSemester[]> {
    const doc = await this.load();
    return [...doc.semesters];
  }

  async createSemester(
    input: Omit<LocalSemester, "id" | "createdAt" | "updatedAt">,
  ): Promise<LocalSemester> {
    const errors = validateSemesterInput(input);
    if (errors.length > 0) throw new ScheduleValidationError(errors);

    const doc = await this.load();
    const semester: LocalSemester = {
      ...input,
      name: input.name.trim(),
      id: generateId("sem"),
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    doc.semesters.push(semester);
    doc.periods[semester.id] = [];
    doc.courses[semester.id] = [];
    await this.persist();
    return semester;
  }

  async updateSemester(
    id: string,
    patch: Partial<Pick<LocalSemester, "name" | "startDate" | "totalWeeks">>,
  ): Promise<void> {
    const doc = await this.load();
    const semester = doc.semesters.find((s) => s.id === id);
    if (!semester) throw new Error("学期不存在");

    const next = { ...semester, ...patch };
    const errors = validateSemesterInput(next);
    if (errors.length > 0) throw new ScheduleValidationError(errors);

    semester.name = next.name.trim();
    semester.startDate = next.startDate;
    semester.totalWeeks = next.totalWeeks;
    semester.updatedAt = nowIso();
    await this.persist();
  }

  /** 删除学期，连带删除该学期的节次表与全部课程 */
  async removeSemester(id: string): Promise<void> {
    const doc = await this.load();
    const exists = doc.semesters.some((s) => s.id === id);
    if (!exists) return;
    doc.semesters = doc.semesters.filter((s) => s.id !== id);
    const { [id]: _removedPeriods, ...restPeriods } = doc.periods;
    doc.periods = restPeriods;
    const { [id]: _removedCourses, ...restCourses } = doc.courses;
    doc.courses = restCourses;
    await this.persist();
  }

  // ─── 节次表 ─────────────────────────────────────────────────

  async getPeriods(semesterId: string): Promise<PeriodSetting[]> {
    const doc = await this.load();
    return [...(doc.periods[semesterId] ?? [])].sort(
      (a, b) => a.index - b.index,
    );
  }

  /** 整体替换节次表（编辑页一次性保存） */
  async setPeriods(
    semesterId: string,
    periods: PeriodSetting[],
  ): Promise<void> {
    const doc = await this.load();
    if (!doc.semesters.some((s) => s.id === semesterId)) {
      throw new Error("学期不存在");
    }
    const sorted = [...periods].sort((a, b) => a.index - b.index);
    const errors = validatePeriods(sorted);
    if (errors.length > 0) throw new ScheduleValidationError(errors);

    doc.periods[semesterId] = sorted;
    await this.persist();
  }

  // ─── 课程 ───────────────────────────────────────────────────

  async listCourses(semesterId: string): Promise<LocalCourse[]> {
    const doc = await this.load();
    return [...(doc.courses[semesterId] ?? [])];
  }

  async createCourse(input: Omit<LocalCourse, "id">): Promise<LocalCourse> {
    const doc = await this.load();
    const semester = doc.semesters.find((s) => s.id === input.semesterId);
    if (!semester) throw new Error("学期不存在");

    const periods = doc.periods[input.semesterId] ?? [];
    const errors = validateCourseInput(input, {
      periods,
      totalWeeks: semester.totalWeeks,
    });
    if (errors.length > 0) throw new ScheduleValidationError(errors);

    const course: LocalCourse = {
      ...input,
      name: input.name.trim(),
      id: generateId("crs"),
    };
    const list = doc.courses[input.semesterId] ?? [];
    list.push(course);
    doc.courses[input.semesterId] = list;
    await this.persist();
    return course;
  }

  async updateCourse(
    courseId: string,
    patch: Partial<Omit<LocalCourse, "id" | "semesterId">>,
  ): Promise<void> {
    const doc = await this.load();
    let target: LocalCourse | undefined;
    let semesterId = "";
    for (const [sid, list] of Object.entries(doc.courses)) {
      const found = list.find((c) => c.id === courseId);
      if (found) {
        target = found;
        semesterId = sid;
        break;
      }
    }
    if (!target) throw new Error("课程不存在");

    const semester = doc.semesters.find((s) => s.id === semesterId);
    if (!semester) throw new Error("学期不存在");

    const next: LocalCourse = { ...target, ...patch };
    const errors = validateCourseInput(next, {
      periods: doc.periods[semesterId] ?? [],
      totalWeeks: semester.totalWeeks,
    });
    if (errors.length > 0) throw new ScheduleValidationError(errors);

    Object.assign(target, next, { name: next.name.trim() });
    await this.persist();
  }

  async removeCourse(courseId: string): Promise<void> {
    const doc = await this.load();
    let changed = false;
    const next: Record<string, LocalCourse[]> = {};
    for (const [sid, list] of Object.entries(doc.courses)) {
      const filtered = list.filter((c) => c.id !== courseId);
      if (filtered.length !== list.length) changed = true;
      if (filtered.length > 0) next[sid] = filtered;
    }
    if (!changed) return;
    doc.courses = next;
    await this.persist();
  }

  // ─── 整学期替换（导入用，§6.3 / §6.5） ──────────────────────

  /**
   * 落入一整个学期（学期元信息 + 节次表 + 课程）。
   * 若 name 与已有学期相同则合并覆盖该学期（复用其 id），否则新建学期。
   * courses 的 semesterId 会被重写为目标学期 id。
   */
  async upsertSemesterDocument(
    semester: Omit<LocalSemester, "id" | "createdAt" | "updatedAt"> & {
      id?: string;
    },
    periods: PeriodSetting[],
    courses: Array<Omit<LocalCourse, "id" | "semesterId">>,
  ): Promise<LocalSemester> {
    const doc = await this.load();

    const existing = doc.semesters.find((s) => s.name === semester.name);
    const target: LocalSemester = existing
      ? {
          ...existing,
          name: semester.name,
          startDate: semester.startDate,
          totalWeeks: semester.totalWeeks,
          updatedAt: nowIso(),
        }
      : {
          id: semester.id ?? generateId("sem"),
          name: semester.name,
          startDate: semester.startDate,
          totalWeeks: semester.totalWeeks,
          createdAt: nowIso(),
          updatedAt: nowIso(),
        };

    if (!existing) {
      doc.semesters.push(target);
    }

    const periodErrors = validatePeriods(periods);
    if (periodErrors.length > 0) {
      throw new ScheduleValidationError(periodErrors);
    }

    doc.periods[target.id] = [...periods].sort((a, b) => a.index - b.index);
    doc.courses[target.id] = courses.map((c) => ({
      ...c,
      id: generateId("crs"),
      semesterId: target.id,
    }));

    await this.persist();
    return target;
  }
}

/** 单例仓库 */
export const scheduleStore = new ScheduleStore();

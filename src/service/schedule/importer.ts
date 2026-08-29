/**
 * JSON 课表导入（Specs §6.3）。
 * 选择文件 → 读取文本 → parse + validate → 匹配学期（同名合并，否则新建）→ upsert。
 */
import * as DocumentPicker from "expo-document-picker";

import { runtimeLogger } from "@/utils/runtimeLogger";

import { generateId } from "./id";
import { scheduleStore } from "./store";
import { validateScheduleJson } from "./validate";

export interface ImportResult {
  /** 新建/合并后的学期 id */
  semesterId: string;
  /** 是否合并到已有学期 */
  merged: boolean;
  /** 学期名 */
  semesterName: string;
  /** 导入的课程数 */
  courseCount: number;
}

/** 从 JSON 文本导入课表 */
export async function importScheduleFromJsonText(
  text: string,
): Promise<ImportResult> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("文件格式错误：不是有效的 JSON");
  }

  const file = validateScheduleJson(parsed);

  const existing = (await scheduleStore.listSemesters()).find(
    (s) => s.name === file.semester.name,
  );

  const semester = await scheduleStore.upsertSemesterDocument(
    {
      name: file.semester.name,
      startDate: file.semester.startDate,
      totalWeeks: file.semester.totalWeeks,
      ...(existing ? { id: existing.id } : { id: generateId("sem") }),
    },
    file.periods,
    file.courses,
  );

  runtimeLogger.info(
    "ScheduleImporter",
    `JSON 导入完成: ${semester.name}, ${file.courses.length} 门课程, ${existing ? "合并" : "新建"}`,
  );
  return {
    semesterId: semester.id,
    merged: Boolean(existing),
    semesterName: semester.name,
    courseCount: file.courses.length,
  };
}

/** 拉起文件选择器并导入；用户取消返回 null */
export async function pickAndImportScheduleFile(): Promise<ImportResult | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: "application/json",
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled) return null;

  const asset = result.assets[0];
  const res = await fetch(asset.uri);
  const text = await res.text();
  return importScheduleFromJsonText(text);
}

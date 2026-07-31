// Materials API — matches Taro src/service/schools/hbut/material.js
import { withCache } from "@/service/utils";
import { runtimeLogger } from "@/utils/runtimeLogger";
import { serverGet } from "@/utils/serverRequest";

function unwrapProtobuf(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (typeof val !== "object") return val;
  const obj = val as Record<string, unknown>;
  if ("String" in obj && "Valid" in obj) {
    return obj.Valid ? String(obj.String) : "";
  }
  if ("Number" in obj && "Valid" in obj) {
    return obj.Valid ? Number(obj.Number) : 0;
  }
  return val;
}

export interface ClassItem {
  class_id: number;
  class_name: string;
  major: string;
  department: string;
  grade: number;
  student_count: number;
  created_at: string;
}

export interface MaterialItem {
  book_id: number;
  isbn: string;
  title: string;
  author: string;
  publisher: string;
  price: number;
  created_at: string;
  extra_info: string;
  semester: string;
  classes: string[];
}

export interface MaterialListResult {
  materials: MaterialItem[];
  total: number;
}

function normalizeClassName(item: unknown): ClassItem {
  if (typeof item === "string") {
    return {
      class_id: 0,
      class_name: item,
      major: "",
      department: "",
      grade: 0,
      student_count: 0,
      created_at: "",
    };
  }
  const obj = item as Record<string, unknown>;
  return {
    class_id: (obj.class_id ?? obj.ClassId ?? 0) as number,
    class_name: String(unwrapProtobuf(obj.class_name ?? obj.ClassName ?? "")),
    major: String(unwrapProtobuf(obj.major ?? obj.Major ?? "")),
    department: String(unwrapProtobuf(obj.department ?? obj.Department ?? "")),
    grade: Number(unwrapProtobuf(obj.grade ?? obj.Grade ?? 0)),
    student_count: Number(
      unwrapProtobuf(obj.student_count ?? obj.StudentCount ?? 0),
    ),
    created_at: String(unwrapProtobuf(obj.created_at ?? obj.CreatedAt ?? "")),
  };
}

function normalizeMaterial(item: Record<string, unknown>): MaterialItem {
  return {
    book_id: (item.book_id ?? item.BookId ?? 0) as number,
    isbn: String(unwrapProtobuf(item.isbn ?? item.Isbn ?? "")),
    title: String(unwrapProtobuf(item.title ?? item.Title ?? "")),
    author: String(unwrapProtobuf(item.author ?? item.Author ?? "")),
    publisher: String(unwrapProtobuf(item.publisher ?? item.Publisher ?? "")),
    price: Number(unwrapProtobuf(item.price ?? item.Price ?? 0)),
    created_at: String(unwrapProtobuf(item.created_at ?? item.CreatedAt ?? "")),
    extra_info: String(unwrapProtobuf(item.extra_info ?? item.ExtraInfo ?? "")),
    semester: String(unwrapProtobuf(item.semester ?? item.Semester ?? "")),
    classes: Array.isArray(item.classes)
      ? item.classes.map((c: unknown) =>
          typeof c === "string"
            ? c
            : String(
                unwrapProtobuf(
                  (c as Record<string, unknown>).class_name ??
                    (c as Record<string, unknown>).ClassName ??
                    c,
                ),
              ),
        )
      : [],
  };
}

export const getMaterialSemesters = withCache(
  async (_forceRefresh = false): Promise<string[]> => {
    const res = await serverGet<unknown[]>("/api/v1/materials/semesters");
    const data = res.data ?? [];
    return Array.isArray(data)
      ? data.map((item) => String(unwrapProtobuf(item)))
      : [];
  },
  { cacheKey: "v1_material_semesters", ttl: 5 * 60 * 1000 },
);

export const getMaterialClasses = withCache(
  async (_forceRefresh = false): Promise<ClassItem[]> => {
    const res = await serverGet<unknown[]>("/api/v1/materials/classes");
    const data = res.data ?? [];
    return Array.isArray(data) ? data.map(normalizeClassName) : [];
  },
  { cacheKey: "v1_material_classes", ttl: 5 * 60 * 1000 },
);

export async function getMaterialList(params: {
  semester?: string;
  class_name?: string;
}): Promise<MaterialListResult> {
  try {
    const queryParams: Record<string, string> = {};
    if (params.semester) queryParams.semester = params.semester;
    if (params.class_name) queryParams.class_name = params.class_name;

    const res = await serverGet<unknown[]>("/api/v1/materials", queryParams);
    const data = res.data ?? [];
    return {
      materials: Array.isArray(data)
        ? data.map((item) => normalizeMaterial(item as Record<string, unknown>))
        : [],
      total: (res as unknown as Record<string, unknown>).total
        ? Number((res as unknown as Record<string, unknown>).total)
        : 0,
    };
  } catch (error) {
    runtimeLogger.error("Material", "获取教材列表失败", error);
    throw error;
  }
}

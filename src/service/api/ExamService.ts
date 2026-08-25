/**
 * 服务门面层（L2）— 考试信息。
 * 与旧 src/service/hubt/ExamInfo.ts 签名一致。
 */
import { endpointExecutor } from "@/service/adapter";

export interface ExamItem {
  kcmc: string;
  jsmc: string;
  kssj: string;
  ksfs: string;
  kspcmc: string;
  zwh: string;
}

export interface ExamResult {
  total: number;
  exams: ExamItem[];
}

export async function getExamInfo(
  semester: string,
  forceRefresh = false,
): Promise<ExamResult> {
  const result = await endpointExecutor.execute(
    "exam",
    { semester },
    { forceRefresh },
  );
  const raw = result as {
    total?: unknown;
    results?: unknown[];
    exams?: unknown[];
  } | null;
  if (!raw) return { total: 0, exams: [] };
  // 引擎输出为 { total, results } 结构（字段未重命名），兼容旧 { total, exams }
  const list = Array.isArray(raw.results) ? raw.results : Array.isArray(raw.exams) ? raw.exams : [];
  const total = typeof raw.total === "number" ? raw.total : Number(raw.total ?? 0);
  return { total: Number.isNaN(total) ? 0 : total, exams: list as ExamItem[] };
}

/**
 * 服务门面层（L2）— 成绩。
 * 与旧 src/service/hubt/Scores.ts / CourseScores.ts 签名一致。
 */
import { endpointExecutor } from "@/service/adapter";

export interface ScoresData {
  gpa: number;
  averageScore: number;
  notPass: number;
  gpaRank: string;
  gottenCredits: number;
  chosenClass: number;
}

export async function getScores(forceRefresh = false): Promise<ScoresData> {
  const result = await endpointExecutor.execute("scores", {}, { forceRefresh });
  return normalizeScores(result);
}

/** 兼容引擎输出（字段名可能为原始 gpa/pjcj/... 或已重命名） */
function normalizeScores(raw: unknown): ScoresData {
  const record = (typeof raw === "object" && raw !== null
    ? raw
    : {}) as Record<string, unknown>;
  const read = (primary: string, fallback: string): unknown => {
    const v = record[primary];
    return v !== undefined ? v : record[fallback];
  };
  const toNumber = (v: unknown): number => {
    const n = Number(v);
    return Number.isNaN(n) ? 0 : n;
  };
  const gpaRank = read("gpaRank", "gpazypm");
  return {
    gpa: toNumber(read("gpa", "gpa")),
    averageScore: toNumber(read("averageScore", "pjcj")),
    notPass: toNumber(read("notPass", "bjgms")),
    gpaRank: typeof gpaRank === "string" || typeof gpaRank === "number"
      ? String(gpaRank)
      : "",
    gottenCredits: toNumber(read("gottenCredits", "hdzxf")),
    chosenClass: toNumber(read("chosenClass", "yxkms")),
  };
}

export interface CourseScoreItem {
  xnxq: string;
  kcmc: string;
  xf: string;
  sfbk: string;
  zhcj: number;
}

export async function getCourseScores(
  semester: string,
  forceRefresh = false,
): Promise<CourseScoreItem[]> {
  const result = await endpointExecutor.execute(
    "courseScores",
    { semester },
    { forceRefresh },
  );
  return (Array.isArray(result) ? result : []) as CourseScoreItem[];
}

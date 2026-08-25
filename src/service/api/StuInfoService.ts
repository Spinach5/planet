/**
 * 服务门面层（L2）— 学生个人信息 / 学籍标识。
 * 与旧 src/service/hubt/StuInfo.ts / GetXhid.ts 签名一致。
 */
import { endpointExecutor } from "@/service/adapter";

export interface CleanStuInfo {
  realName: string;
  stuId: string;
  grade: string;
  majority: string;
  class: string;
  college: string;
  xhid: string;
}

export async function getStuInfo(): Promise<CleanStuInfo> {
  const result = await endpointExecutor.execute("stuInfo");
  const record = (typeof result === "object" && result !== null
    ? result
    : {}) as Record<string, unknown>;
  const xhid = record.xhid;
  const str = (v: unknown): string =>
    typeof v === "string"
      ? v
      : typeof v === "number" || typeof v === "boolean"
        ? String(v)
        : "";
  return {
    realName: str(record.realName),
    stuId: str(record.stuId),
    grade: str(record.grade),
    majority: str(record.majority),
    class: str(record.class),
    college: str(record.college),
    xhid: typeof xhid === "string" ? xhid : "",
  };
}

/** 获取学籍标识 xhid（引擎内部经 session 注入）。 */
export async function getXhid(): Promise<string> {
  const result = await endpointExecutor.execute("xhid");
  const record = (typeof result === "object" && result !== null
    ? result
    : {}) as Record<string, unknown>;
  const id = record.id;
  if (typeof id !== "string" || id === "") {
    throw new Error("获取 xhid 失败：响应数据中无 id 字段");
  }
  return id;
}

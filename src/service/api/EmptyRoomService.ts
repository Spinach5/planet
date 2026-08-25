/**
 * 服务门面层（L2）— 空教室 / 教学楼 / 教室类型。
 * 与旧 src/service/hubt/emptyClassRoom.ts 导出签名一致（页面零改动）。
 */
import { endpointExecutor } from "@/service/adapter";

export interface EmptyRoomItem {
  jsmc: string;
  jslx: string;
  jxlmc: string;
  maxvolume: string;
}

/**
 * 提取教学楼名称→代码映射，如 { "1教": "9" }。
 * 复用 emptyRoomHtml 接口的 HTML 响应，内部经 selectOptions 变换解析。
 */
export async function getTeachBuilding(): Promise<Record<string, string>> {
  const result = await endpointExecutor.execute("emptyRoomHtml");
  const record = result as { building?: Record<string, string> } | null;
  const data = record?.building ?? {};
  if (Object.keys(data).length === 0) {
    throw new Error("未能解析到任何教学楼信息");
  }
  return data;
}

/** 提取教室类型分类，如 { "1": "普通教室" }。 */
export async function getTeachBuildingCategory(): Promise<
  Record<string, string>
> {
  const result = await endpointExecutor.execute("emptyRoomCategoryHtml");
  const record = result as { category?: Record<string, string> } | null;
  const data = record?.category ?? {};
  if (Object.keys(data).length === 0) {
    throw new Error("未能解析到任何教室类型信息");
  }
  return data;
}

/** 查询空教室。 */
export async function getEmptyClassRoom(
  buildingCode: string,
  weekNum: number,
  weekday: number,
  sectionStr: string,
): Promise<EmptyRoomItem[]> {
  const result = await endpointExecutor.execute("emptyRoom", {
    buildingCode,
    weekNum,
    weekday,
    sectionStr,
  });
  return (Array.isArray(result) ? result : []) as EmptyRoomItem[];
}

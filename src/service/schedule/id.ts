/**
 * 零依赖 id 生成器（Specs §5.3）。
 * JSON 导入与教务导入总是生成新 id，保证重复导入不覆盖既有数据。
 */
export type IdPrefix = "sem" | "crs";

export function generateId(prefix: IdPrefix): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

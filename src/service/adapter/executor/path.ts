/**
 * 可配置请求引擎 — 深层字段读取。
 * 支持点路径（'page.total'）与括号路径（'data[0].id'）。
 */
function isIndexLike(token: string): boolean {
  return /^\d+$/.test(token);
}

export function getField(obj: unknown, path: string): unknown {
  if (obj === null || obj === undefined) return undefined;
  if (typeof path !== "string" || path === "") return obj;

  const tokens = path.split(".").flatMap((segment) => {
    if (segment === "") return [];
    // 支持 arr[0] 形式：拆出 arr 与 0
    const parts: string[] = [];
    const match = /^([^[]*)\[(.+)\]$/.exec(segment);
    if (match) {
      if (match[1]) parts.push(match[1]);
      parts.push(match[2]);
    } else {
      parts.push(segment);
    }
    return parts;
  });

  let current: unknown = obj;
  for (const token of tokens) {
    if (current === null || current === undefined) return undefined;
    if (typeof current !== "object") return undefined;
    const key = isIndexLike(token) ? Number(token) : token;
    const container = current as Record<string | number, unknown>;
    current = container[key];
  }
  return current;
}

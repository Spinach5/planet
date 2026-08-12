/**
 * 字符串哈希与颜色生成工具函数。
 * 移植自 Taro 版本的 getHashCode.js。
 */

/** 简单字符串哈希（Java String.hashCode 风格），返回非负整数 */
export function getHashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

/** 根据名称稳定生成一个颜色（hsl），同一名称颜色一致 */
export function getColorFromName(name: string): string {
  const hue = getHashCode(name) % 360;
  return `hsl(${String(hue)}, 70%, 55%)`;
}

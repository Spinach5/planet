/**
 * 轻量 semver 比较（仅主.次.补丁，支持缺省补丁位）。
 * 远程配置版本比对与 schemaVersion 主版本兼容判断使用。
 */
export interface SemVer {
  major: number;
  minor: number;
  patch: number;
}

const SEMVER_RE = /^(\d+)\.(\d+)(?:\.(\d+))?/;

export function parseSemVer(version: string): SemVer | null {
  const match = SEMVER_RE.exec(version);
  return match
    ? {
        major: Number(match[1]),
        minor: Number(match[2]),
        patch: match[3] ? Number(match[3]) : 0,
      }
    : null;
}

/** a > b 返回 1，a < b 返回 -1，相等返回 0；无法解析视为 0（与任意版本相等比较安全） */
export function compareSemVer(a: string, b: string): number {
  const av = parseSemVer(a);
  const bv = parseSemVer(b);
  if (!av || !bv) return 0;
  if (av.major !== bv.major) return av.major > bv.major ? 1 : -1;
  if (av.minor !== bv.minor) return av.minor > bv.minor ? 1 : -1;
  return av.patch === bv.patch ? 0 : av.patch > bv.patch ? 1 : -1;
}

/** 主版本号是否一致（用于判断配置 schema 是否兼容当前解析器） */
export function sameMajorVersion(a: string, b: string): boolean {
  const av = parseSemVer(a);
  const bv = parseSemVer(b);
  return !!av && !!bv && av.major === bv.major;
}

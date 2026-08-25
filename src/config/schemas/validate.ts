/**
 * 配置驱动请求引擎 — 配置运行时校验。
 * 结构 + 必填 + 类型校验，校验失败抛出带路径信息的错误。
 * 注：校验外部输入的未知结构是动态场景，`no-unsafe-*` / `no-base-to-string` 等规则在此豁免。
 */
/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-base-to-string, @typescript-eslint/restrict-template-expressions, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return */
import type { EndpointConfig, SchoolConfig } from "./types";

/** 校验错误，携带配置中的出错路径 */
export class ConfigValidationError extends Error {
  readonly path: string;

  constructor(path: string, message: string) {
    super(`配置校验失败 [${path}]: ${message}`);
    this.name = "ConfigValidationError";
    this.path = path;
  }
}

const FIELD_MAPPING_KEYS = ["to", "mask", "drop"] as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fail(path: string, message: string): never {
  throw new ConfigValidationError(path, message);
}

function checkString(value: unknown, path: string, field: string): void {
  if (typeof value !== "string" || value.length === 0) {
    fail(`${path}.${field}`, `必须是非空字符串，实际为 ${typeof value}`);
  }
}

function validateFieldMappingSpec(
  value: unknown,
  path: string,
): void {
  if (!isPlainObject(value)) fail(path, "字段映射必须是对象");
  for (const key of Object.keys(value)) {
    const spec = value[key];
    if (!isPlainObject(spec)) {
      fail(`${path}.${key}`, "字段映射值必须是对象");
    }
    const record = spec;
    for (const field of Object.keys(record)) {
      if (!FIELD_MAPPING_KEYS.includes(field as (typeof FIELD_MAPPING_KEYS)[number])) {
        fail(`${path}.${key}`, `未知字段映射属性 "${field}"`);
      }
    }
    if (record.drop === true && record.mask !== undefined) {
      fail(`${path}.${key}`, "drop 与 mask 不能同时存在");
    }
    if (record.to !== undefined && typeof record.to !== "string") {
      fail(`${path}.${key}.to`, "to 必须是字符串");
    }
    if (record.mask !== undefined && typeof record.mask !== "string") {
      fail(`${path}.${key}.mask`, "mask 必须是字符串");
    }
  }
}

const TRANSFORM_OPS = new Set([
  "stripHtml",
  "typeCast",
  "renameFields",
  "regexExtract",
  "selectOptions",
  "dedupeMerge",
  "sort",
]);

function validateTransforms(value: unknown, path: string): void {
  if (value === undefined) return;
  if (!Array.isArray(value)) fail(path, "transforms 必须是数组");
  value.forEach((spec, index) => {
    const itemPath = `${path}[${index}]`;
    if (!isPlainObject(spec)) fail(itemPath, "变换规格必须是对象");
    const op = spec.op;
    if (typeof op !== "string" || !TRANSFORM_OPS.has(op)) {
      fail(itemPath, `未知变换操作 "${String(op)}"`);
    }
  });
}

function validateParamSpec(value: unknown, path: string): void {
  if (!isPlainObject(value)) fail(path, "参数定义必须是对象");
  const param = value;
  checkString(param.name, path, "name");
  const source = param.source;
  if (source !== "args" && source !== "session" && source !== "constant") {
    fail(`${path}.source`, `非法来源 "${String(source)}"`);
  }
  if (param.type !== undefined) {
    if (
      param.type !== "string" &&
      param.type !== "number" &&
      param.type !== "boolean"
    ) {
      fail(`${path}.type`, `非法类型 "${String(param.type)}"`);
    }
  }
  if (source === "constant" && param.value === undefined) {
    fail(`${path}.value`, "constant 来源必须提供 value");
  }
  if (param.required !== undefined && typeof param.required !== "boolean") {
    fail(`${path}.required`, "required 必须是布尔值");
  }
}

function validateEndpoint(value: unknown, path: string): void {
  if (!isPlainObject(value)) fail(path, "接口配置必须是对象");
  const ep = value;
  checkString(ep.name, path, "name");
  if (ep.method !== "GET" && ep.method !== "POST") {
    fail(`${path}.method`, `非法方法 "${String(ep.method)}"`);
  }
  checkString(ep.pathTemplate, path, "pathTemplate");

  if (!Array.isArray(ep.params)) fail(`${path}.params`, "params 必须是数组");
  ep.params.forEach((p, i) => validateParamSpec(p, `${path}.params[${i}]`));

  const statusCheck = ep.statusCheck;
  if (!isPlainObject(statusCheck)) fail(`${path}.statusCheck`, "statusCheck 必须是对象");
  if (!Array.isArray(statusCheck.httpCodes)) {
    fail(`${path}.statusCheck.httpCodes`, "httpCodes 必须是数组");
  }
  if (statusCheck.bizRule !== undefined) {
    const rule = statusCheck.bizRule as Record<string, unknown>;
    if (!isPlainObject(rule) || typeof rule.key !== "string") {
      fail(`${path}.statusCheck.bizRule`, "bizRule 必须包含字符串 key");
    }
  }

  if (ep.responseAdapter !== "json-ret" &&
    ep.responseAdapter !== "html-regex" &&
    ep.responseAdapter !== "xml" &&
    ep.responseAdapter !== "csv"
  ) {
    fail(`${path}.responseAdapter`, `非法响应适配器 "${String(ep.responseAdapter)}"`);
  }

  const cache = ep.cache;
  if (!isPlainObject(cache)) fail(`${path}.cache`, "cache 必须是对象");
  // ttl 为 0 表示永久缓存/不缓存（由 CacheDirector 解释），其余必须为正数
  if (typeof cache.ttl !== "number" || cache.ttl < 0) {
    fail(`${path}.cache.ttl`, "ttl 必须是非负数");
  }
  checkString(cache.keyTemplate, path, "cache.keyTemplate");
  if (cache.group !== undefined && typeof cache.group !== "string") {
    fail(`${path}.cache.group`, "group 必须是字符串");
  }

  validateTransforms(ep.transforms, `${path}.transforms`);
  if (ep.fieldMapping !== undefined) {
    validateFieldMappingSpec(ep.fieldMapping, `${path}.fieldMapping`);
  }

  if (ep.pagination !== undefined) {
    const p = ep.pagination as Record<string, unknown>;
    if (!isPlainObject(p)) fail(`${path}.pagination`, "pagination 必须是对象");
    checkString(p.totalKey, path, "pagination.totalKey");
    checkString(p.sizeParam, path, "pagination.sizeParam");
    if (typeof p.pageSize !== "number" || p.pageSize <= 0) {
      fail(`${path}.pagination.pageSize`, "pageSize 必须是正数");
    }
  }
}

/**
 * 运行时校验一份学校配置。
 * 通过则返回原对象（类型收窄），失败抛出 ConfigValidationError。
 */
export function validateSchoolConfig(value: unknown): SchoolConfig {
  if (!isPlainObject(value)) fail("$", "学校配置必须是对象");
  const cfg = value;

  checkString(cfg.schemaVersion, "$", "schemaVersion");
  checkString(cfg.schoolId, "$", "schoolId");
  checkString(cfg.name, "$", "name");
  checkString(cfg.baseUrl, "$", "baseUrl");
  if (
    cfg.authStrategy !== "cookie-rsa-captcha" &&
    cfg.authStrategy !== "jwt-bearer" &&
    cfg.authStrategy !== "oauth"
  ) {
    fail("$.authStrategy", `非法认证策略 "${String(cfg.authStrategy)}"`);
  }
  checkString(cfg.semesterFormat, "$", "semesterFormat");

  if (!Array.isArray(cfg.endpoints) || cfg.endpoints.length === 0) {
    fail("$.endpoints", "endpoints 必须是非空数组");
  }
  cfg.endpoints.forEach((ep, i) => validateEndpoint(ep, `$.endpoints[${i}]`));

  // 能力名唯一性
  const names = new Set<string>();
  for (const ep of cfg.endpoints) {
    const epName = (ep as EndpointConfig).name;
    if (names.has(epName)) fail("$.endpoints", `能力名重复: ${epName}`);
    names.add(epName);
  }
  if (!isPlainObject(cfg.cache)) fail("$.cache", "cache 必须是对象");
  if (typeof cfg.cache.defaultTtl !== "number" || cfg.cache.defaultTtl <= 0) {
    fail("$.cache.defaultTtl", "defaultTtl 必须是正数");
  }

  validateTransforms(cfg.transforms, "$.transforms");
  if (cfg.fieldMapping !== undefined) {
    validateFieldMappingSpec(cfg.fieldMapping, "$.fieldMapping");
  }

  return cfg as unknown as SchoolConfig;
}

/** 校验配置源描述（用户导入的源描述文件） */
export function validateConfigSource(value: unknown): {
  name?: string;
  url: string;
  version?: string;
  description?: string;
} {
  if (!isPlainObject(value)) fail("$", "配置源描述必须是对象");
  const src = value;
  if (typeof src.url !== "string" || src.url.length === 0) {
    fail("$.url", "url 必填");
  }
  if (src.name !== undefined && typeof src.name !== "string") {
    fail("$.name", "name 必须是字符串");
  }
  if (src.version !== undefined && typeof src.version !== "string") {
    fail("$.version", "version 必须是字符串");
  }
  if (src.description !== undefined && typeof src.description !== "string") {
    fail("$.description", "description 必须是字符串");
  }
  return {
    name: typeof src.name === "string" ? src.name : undefined,
    url: src.url,
    version: typeof src.version === "string" ? src.version : undefined,
    description:
      typeof src.description === "string" ? src.description : undefined,
  };
}

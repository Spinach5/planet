/**
 * 配置驱动请求引擎 — 配置运行时校验。
 * 结构 + 必填 + 类型校验，校验失败抛出带路径信息的错误。
 * 注：校验外部输入的未知结构是动态场景，`no-unsafe-*` / `no-base-to-string` 等规则在此豁免。
 */
/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-base-to-string, @typescript-eslint/restrict-template-expressions */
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

const LOGIN_STEP_OPS = new Set([
  "clearCookies",
  "encryptPassword",
  "solveCaptcha",
  "loginRequest",
]);

/** 校验登录成功判定（http-redirect / biz-rule 二选一）。 */
function validateLoginSuccess(value: unknown, path: string): void {
  if (!isPlainObject(value)) fail(path, "success 必须是对象");
  const success = value;
  if (success.type === "http-redirect") {
    if (success.redirectRange !== undefined) {
      const range = success.redirectRange;
      if (
        !Array.isArray(range) ||
        range.length !== 2 ||
        typeof range[0] !== "number" ||
        typeof range[1] !== "number" ||
        range[0] >= range[1]
      ) {
        fail(`${path  }.redirectRange`, "redirectRange 必须为两个递增数字");
      }
    }
  } else if (success.type === "biz-rule") {
    const rule = success.bizRule;
    if (!isPlainObject(rule) || typeof rule.key !== "string") {
      fail(`${path  }.bizRule`, "bizRule 必须包含字符串 key");
    }
    if (rule.okValue === undefined) {
      fail(`${path  }.bizRule.okValue`, "bizRule 必须提供 okValue");
    }
  } else {
    fail(path, `非法成功判定类型 "${String(success.type)}"`);
  }
}

/** 校验登录失败判定（可选）。 */
function validateFailureRule(value: unknown, path: string): void {
  if (!isPlainObject(value)) fail(path, "failureRule 必须是对象");
  const rule = value;
  if (typeof rule.key !== "string") {
    fail(`${path  }.key`, "failureRule 必须包含字符串 key");
  }
  if (rule.notOkValue === undefined) {
    fail(`${path  }.notOkValue`, "failureRule 必须提供 notOkValue");
  }
  if (rule.messageKey !== undefined && typeof rule.messageKey !== "string") {
    fail(`${path  }.messageKey`, "messageKey 必须是字符串");
  }
}

/** 校验登录取值来源（args / step / constant 三分支）。 */
function validateLoginValueSource(value: unknown, path: string): void {
  if (!isPlainObject(value)) fail(path, "取值来源必须是对象");
  const src = value;
  if (src.source === "args") {
    checkString(src.key, path, "key");
  } else if (src.source === "step") {
    checkString(src.from, path, "from");
  } else if (src.source === "constant") {
    if (src.value === undefined) {
      fail(`${path  }.value`, "constant 来源必须提供 value");
    }
  } else {
    fail(`${path  }.source`, `非法取值来源 "${String(src.source)}"`);
  }
}

/** 校验登录请求体单个字段。 */
function validateLoginBodyParam(value: unknown, path: string): void {
  if (!isPlainObject(value)) fail(path, "请求体字段必须是对象");
  const param = value;
  checkString(param.name, path, "name");
  validateLoginValueSource(param.value, `${path  }.value`);
  if (param.required !== undefined && typeof param.required !== "boolean") {
    fail(`${path  }.required`, "required 必须是布尔值");
  }
  if (param.omitEmpty !== undefined && typeof param.omitEmpty !== "boolean") {
    fail(`${path  }.omitEmpty`, "omitEmpty 必须是布尔值");
  }
}

/**
 * 校验登录步骤序列（steps）。
 * op 分派校验 + 拓扑顺序（step 来源只能引用前置步骤的 output）+ output 变量名唯一。
 */
function validateLoginSteps(value: unknown, path: string): void {
  if (!Array.isArray(value) || value.length === 0) {
    fail(path, "steps 必须是非空数组");
  }
  const ids = new Set<string>();
  const produced = new Set<string>();
  // step 来源引用检查：from 必须指向「位置在前」的步骤已产出的 output
  const checkSourceRef = (src: unknown, srcPath: string): void => {
    if (isPlainObject(src) && src.source === "step") {
      const from = src.from;
      if (typeof from !== "string") return; // 结构错误已在上层报
      if (!produced.has(from)) {
        fail(srcPath, `引用了未定义或后置的变量 "${from}"`);
      }
    }
  };

  value.forEach((step, index) => {
    const itemPath = `${path}[${index}]`;
    if (!isPlainObject(step)) fail(itemPath, "步骤必须是对象");
    const st = step;
    checkString(st.id, itemPath, "id");
    const id = st.id as string;
    if (ids.has(id)) {
      fail(`${itemPath  }.id`, `步骤 id 重复: ${id}`);
    }
    ids.add(id);

    const op = st.op;
    if (typeof op !== "string" || !LOGIN_STEP_OPS.has(op)) {
      fail(`${itemPath  }.op`, `未知登录步骤操作 "${String(op)}"`);
    }

    if (op === "clearCookies") {
      // 无输入/输出，无额外必填
    } else if (op === "encryptPassword") {
      const algorithm = st.algorithm;
      if (algorithm !== "rsa" && algorithm !== "none") {
        fail(`${itemPath  }.algorithm`, `非法加密算法 "${String(algorithm)}"`);
      }
      if (algorithm === "rsa") {
        checkString(st.publicKey, itemPath, "publicKey");
      }
      validateLoginValueSource(st.input, `${itemPath  }.input`);
      checkSourceRef(st.input, `${itemPath  }.input`);
      checkString(st.output, itemPath, "output");
      const encryptOutput = st.output as string;
      if (produced.has(encryptOutput)) {
        fail(`${itemPath  }.output`, `output 变量名重复: ${encryptOutput}`);
      }
      produced.add(encryptOutput);
    } else if (op === "solveCaptcha") {
      // provider 为求解器名，合法性由运行时注册表判定（配置校验不感知代码注册表）
      checkString(st.provider, itemPath, "provider");
      checkString(st.captchaId, itemPath, "captchaId");
      if (st.baseUrl !== undefined && typeof st.baseUrl !== "string") {
        fail(`${itemPath  }.baseUrl`, "baseUrl 必须是字符串");
      }
      if (st.aiSolveUrl !== undefined && typeof st.aiSolveUrl !== "string") {
        fail(`${itemPath  }.aiSolveUrl`, "aiSolveUrl 必须是字符串");
      }
      if (st.referer !== undefined && typeof st.referer !== "string") {
        fail(`${itemPath  }.referer`, "referer 必须是字符串");
      }
      checkString(st.output, itemPath, "output");
      const captchaOutput = st.output as string;
      if (produced.has(captchaOutput)) {
        fail(`${itemPath  }.output`, `output 变量名重复: ${captchaOutput}`);
      }
      produced.add(captchaOutput);
      if (st.optional !== undefined && typeof st.optional !== "boolean") {
        fail(`${itemPath  }.optional`, "optional 必须是布尔值");
      }
    } else if (op === "loginRequest") {
      if (st.method !== "POST") {
        fail(`${itemPath  }.method`, "登录方法必须为 POST");
      }
      checkString(st.pathTemplate, itemPath, "pathTemplate");
      if (st.headers !== undefined && !isPlainObject(st.headers)) {
        fail(`${itemPath  }.headers`, "headers 必须是对象");
      }
      const body = st.body;
      if (!Array.isArray(body) || body.length === 0) {
        fail(`${itemPath  }.body`, "body 必须是非空数组");
      }
      body.forEach((p, i) => {
        const pPath = `${itemPath}.body[${i}]`;
        validateLoginBodyParam(p, pPath);
        checkSourceRef(p.value, `${pPath  }.value`);
      });
      validateLoginSuccess(st.success, `${itemPath  }.success`);
      if (st.failureRule !== undefined) {
        validateFailureRule(st.failureRule, `${itemPath  }.failureRule`);
      }
      if (st.output !== undefined) {
        checkString(st.output, itemPath, "output");
        const loginOutput = st.output as string;
        if (produced.has(loginOutput)) {
          fail(`${itemPath  }.output`, `output 变量名重复: ${loginOutput}`);
        }
        produced.add(loginOutput);
      }
    }
  });
}

/**
 * 校验学校级认证配置（auth 段，可选字段）。
 * 结构 + 必填 + 类型校验，失败抛出带路径信息的 ConfigValidationError。
 * steps 与 login+password（兼容糖）至少存在其一；返回校验后的 auth 对象（类型收窄）。
 */
function validateAuth(value: unknown, path: string): Record<string, unknown> {
  if (!isPlainObject(value)) fail(path, "认证配置必须是对象");
  const auth = value;
  if (
    auth.strategy !== "cookie-rsa-captcha" &&
    auth.strategy !== "jwt-bearer" &&
    auth.strategy !== "oauth"
  ) {
    fail(`${path}.strategy`, `非法认证策略 "${String(auth.strategy)}"`);
  }

  const hasSteps = auth.steps !== undefined;
  const hasLogin = auth.login !== undefined;
  const hasPassword = auth.password !== undefined;
  if (!hasSteps && !(hasLogin && hasPassword)) {
    fail(path, "登录配置必须提供 steps，或 login+password（兼容糖）");
  }

  // 登录步骤序列（首选）
  if (hasSteps) {
    validateLoginSteps(auth.steps, `${path}.steps`);
  }

  // 兼容糖：login 端点（可选）
  if (hasLogin) {
    const login = auth.login;
    if (!isPlainObject(login)) fail(`${path}.login`, "登录配置必须是对象");
    if (login.method !== "POST") {
      fail(`${path}.login.method`, "登录方法必须为 POST");
    }
    checkString(login.pathTemplate, path, "login.pathTemplate");

    const params = login.params;
    if (!Array.isArray(params)) fail(`${path}.login.params`, "params 必须是数组");
    params.forEach((p, i) => validateParamSpec(p, `${path}.login.params[${i}]`));

    if (login.passwordField !== undefined && typeof login.passwordField !== "string") {
      fail(`${path}.login.passwordField`, "passwordField 必须是字符串");
    }
    const passwordField =
      typeof login.passwordField === "string" ? login.passwordField : "password";

    // 必须存在 username 与密码参数（source === 'args'）
    const hasUsername = params.some(
      (p) => p.name === "username" && p.source === "args",
    );
    if (!hasUsername) {
      fail(`${path}.login.params`, "缺少 username 参数（source 必须为 args）");
    }
    const hasPasswordParam = params.some(
      (p) => p.name === passwordField && p.source === "args",
    );
    if (!hasPasswordParam) {
      fail(
        `${path}.login.params`,
        `缺少密码参数 "${passwordField}"（source 必须为 args）`,
      );
    }

    validateLoginSuccess(login.success, `${path}.login.success`);

    if (login.failureRule !== undefined) {
      validateFailureRule(login.failureRule, `${path}.login.failureRule`);
    }
  }

  // 兼容糖：密码加密规格（可选）
  if (hasPassword) {
    const password = auth.password;
    if (!isPlainObject(password)) fail(`${path}.password`, "密码加密配置必须是对象");
    if (password.type === "rsa") {
      checkString(password.publicKey, path, "password.publicKey");
    } else if (password.type !== "none") {
      fail(`${path}.password.type`, `非法密码加密类型 "${String(password.type)}"`);
    }
  }

  // 验证码规格（可选）
  if (auth.captcha !== undefined) {
    const captcha = auth.captcha;
    if (!isPlainObject(captcha)) fail(`${path}.captcha`, "验证码配置必须是对象");
    if (captcha.type === "chaoxing-slide") {
      checkString(captcha.captchaId, path, "captcha.captchaId");
      if (captcha.baseUrl !== undefined && typeof captcha.baseUrl !== "string") {
        fail(`${path}.captcha.baseUrl`, "baseUrl 必须是字符串");
      }
      if (captcha.aiSolveUrl !== undefined && typeof captcha.aiSolveUrl !== "string") {
        fail(`${path}.captcha.aiSolveUrl`, "aiSolveUrl 必须是字符串");
      }
      if (captcha.referer !== undefined && typeof captcha.referer !== "string") {
        fail(`${path}.captcha.referer`, "referer 必须是字符串");
      }
    } else if (captcha.type !== "none") {
      fail(`${path}.captcha.type`, `非法验证码类型 "${String(captcha.type)}"`);
    }
  }

  return auth;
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
  // auth 段（可选）：存在时严格校验，且与顶层 authStrategy 一致
  if (cfg.auth !== undefined) {
    const auth = validateAuth(cfg.auth, "$.auth");
    if (auth.strategy !== cfg.authStrategy) {
      fail(
        "$.auth.strategy",
        `与顶层 authStrategy("${cfg.authStrategy}") 不一致`,
      );
    }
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

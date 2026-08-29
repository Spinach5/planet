/**
 * 配置驱动请求引擎 — 配置数据模型。
 * 定义学校配置（SchoolConfig）、接口配置（EndpointConfig）与变换/脱敏规格。
 * 详见 docs/superpowers/specs/config-driven-engine-spec.md。
 */

export type AuthType = "cookie-rsa-captcha" | "jwt-bearer" | "oauth";

export type ResponseAdapterKind = "json-ret" | "html-regex" | "xml" | "csv";

/** 密码加密规格 */
export type PasswordEncryptSpec =
  | { type: "rsa"; publicKey: string }
  | { type: "none" };

/** 验证码规格（缺省或 type='none' 表示无验证码） */
export type CaptchaSpec =
  | {
      type: "chaoxing-slide";
      captchaId: string;
      /** 覆盖全局 CAPTCHA_BASE，缺省沿用 EXPO_PUBLIC_CAPTCHA_BASE */
      baseUrl?: string;
      /** AI 缺口求解服务地址：POST {shadeImage, cutoutImage} → {success, data:{x}}；缺省用自有后端 SERVER_BASE/api/captcha/solve */
      aiSolveUrl?: string;
      /** 发送给超星的 referer（学校登录页 URL），缺省用教务 baseUrl + /admin/login */
      referer?: string;
    }
  | { type: "none" };

/** 登录成功判定 */
export type LoginSuccessSpec =
  | {
      type: "http-redirect";
      redirectRange?: [number, number];
      /**
       * 传输层会自动跟随重定向（RN 原生网络层 OkHttp/NSURLSession 跟随 302），
       * 服务端重定向成功后最终表现为 200 + 目标页（非 JSON 响应体）。
       * true 时允许 200 + 非 JSON（或业务码为成功值）视为重定向跟随后的成功。
       */
      followRedirects?: boolean;
    }
  | { type: "biz-rule"; bizRule: { key: string; okValue: string | number } };

/** 登录失败判定（业务码提取友好错误文案，如「密码输入错误」） */
export interface LoginFailureRule {
  key: string;
  notOkValue: string | number;
  messageKey?: string;
}

/** 登录请求规格（cookie-rsa-captcha / jwt-bearer 登录端点） */
export interface LoginEndpointSpec {
  method: "POST";
  pathTemplate: string;
  /** 请求体参数：username/password 来自 args，vcode/rememberMe 等为常量 */
  params: ParamSpec[];
  /** 密码参数名（缺省 'password'），发送前由策略按 password 规格加密 */
  passwordField?: string;
  success: LoginSuccessSpec;
  /** 失败时业务码判定（可选），用于「密码错误」等提示 */
  failureRule?: LoginFailureRule;
}

/** 登录步骤的取值来源：从入参 / 前置步骤产出 / 常量取值 */
export type LoginValueSource =
  | { source: "args"; key: string } // 初始入参（username / password）
  | { source: "step"; from: string } // 前置步骤 output 写入的变量名
  | { source: "constant"; value: string | number | boolean };

/** 登录请求体单个字段：name 为表单字段名，value 为取值来源 */
export interface LoginBodyParam {
  name: string;
  value: LoginValueSource;
  required?: boolean;
  /** 值为空（undefined/null/""）时不发送该字段（如 jcaptchaCode） */
  omitEmpty?: boolean;
}

/** 登录步骤（可辨识联合，按 op 分派执行） */
export type LoginStep =
  /** 清 Cookie（无输入/输出，副作用） */
  | { id: string; op: "clearCookies" }
  /** 密码加密：input 为明文来源，output 为密文变量名 */
  | {
      id: string;
      op: "encryptPassword";
      algorithm: "rsa" | "none";
      /** algorithm === "rsa" 时必填 */
      publicKey?: string;
      input: LoginValueSource;
      output: string;
    }
  /** 验证码/滑块求解：provider 指定插件，options 为插件专属参数；output 为凭证变量名；optional=true 时求解失败仍继续 */
  | {
      id: string;
      op: "solveCaptcha";
      /** 插件唯一标识，运行时按注册表派发（内置 "chaoxing-slide"；新平台新增插件并注册） */
      provider: string;
      /** 插件专属参数（自由形态，由插件 validateOptions 校验）；缺省 {} */
      options?: Record<string, unknown>;
      /** 求解结果（凭证）写入的变量名，供 loginRequest.body 以 step 来源引用 */
      output: string;
      optional?: boolean;
    }
  /** 提交登录请求（含成功/失败判定，与响应强耦合） */
  | {
      id: string;
      op: "loginRequest";
      method: "POST";
      pathTemplate: string;
      headers?: Record<string, string>;
      body: LoginBodyParam[];
      success: LoginSuccessSpec;
      failureRule?: LoginFailureRule;
      /** 可选：把解析后的响应（或响应体）写入上下文，供后续步骤使用 */
      output?: string;
    };

/** 学校级认证/登录配置 */
export interface AuthConfig {
  /** 认证策略类型（选择 AuthStrategy 实现） */
  strategy: AuthType;
  /** 登录步骤序列（首选）：存在时直接按序执行 */
  steps?: LoginStep[];
  /** ↓ 兼容糖（deprecated）：与 steps 二选一，等价于固定四步的简写（见 synthesizeSteps） */
  login?: LoginEndpointSpec;
  password?: PasswordEncryptSpec;
  captcha?: CaptchaSpec;
}

export interface SchoolConfig {
  /** 配置 schema 版本，用于向前兼容（semver） */
  schemaVersion: string;
  /** 学校唯一标识，如 'hbut' */
  schoolId: string;
  /** 学校展示名 */
  name: string;
  /** 教务系统 baseUrl（覆盖 EXPO_PUBLIC_HBUT_BASE 的默认值） */
  baseUrl: string;
  /** 认证策略（兼容字段，与 auth.strategy 保持一致；auth 存在时以 auth.strategy 为准） */
  authStrategy: AuthType;
  /** 登录/认证详细配置（可选，向后兼容旧配置源） */
  auth?: AuthConfig;
  /** 学期格式正则，用于校验 semester 参数 */
  semesterFormat: string;
  /** 接口级配置 */
  endpoints: EndpointConfig[];
  /** 学校级字段映射（缺省模板，接口可覆盖） */
  fieldMapping?: Record<string, FieldMappingSpec>;
  /** 学校级变换（对每个接口前置执行） */
  transforms?: TransformSpec[];
  /** 默认缓存策略 */
  cache: {
    defaultTtl: number;
  };
}

export interface EndpointConfig {
  /** 能力名，唯一，如 'schedule' | 'scores' | 'exam' | 'emptyRoom' */
  name: string;
  method: "GET" | "POST";
  /** 含 {param} 占位符，如 '/admin/pkgl/xskb/sdpkkbList?xnxq={semester}&xhid={xhid}' */
  pathTemplate: string;
  /** 参数定义 */
  params: ParamSpec[];
  /** 附加请求头 */
  headers?: Record<string, string>;
  /** POST 请求体：固定字符串（已编码的表单）；缺省时由 params 中 source='constant' 的项编码 */
  body?: string;
  /** 状态校验 */
  statusCheck: {
    httpCodes: number[];
    bizRule?: {
      key: string;
      okValue: string | number;
    };
  };
  /** 分页（可选） */
  pagination?: PaginationSpec;
  /** 响应格式适配器 */
  responseAdapter: ResponseAdapterKind;
  /** 接口级变换，与学校级合并后执行 */
  transforms?: TransformSpec[];
  /** 接口级字段映射 / 脱敏 */
  fieldMapping?: Record<string, FieldMappingSpec>;
  /** 缓存策略 */
  cache: {
    ttl: number;
    keyTemplate: string;
    group?: string;
  };
}

export interface ParamSpec {
  name: string;
  type?: "string" | "number" | "boolean";
  /** 参数来源 */
  source: "args" | "session" | "constant";
  /** 读取 args/session 时的字段名，缺省等于 name */
  key?: string;
  /** source === 'constant' 时的固定值 */
  value?: unknown;
  required?: boolean;
  default?: unknown;
}

export interface PaginationSpec {
  /** 响应中 total 字段的路径（如 'total' 或 'page.total'） */
  totalKey: string;
  /** 请求中 size 参数名（如 'page.size'） */
  sizeParam: string;
  pageSize: number;
  /** 默认 'results' */
  resultsKey?: string;
  /** 默认 'page.pn'（部分接口如 trainPlan 使用） */
  pageParam?: string;
  /** 防止内存溢出的最大页大小 */
  maxPageSize?: number;
}

export interface FieldMappingSpec {
  /** 目标统一字段名 */
  to?: string;
  /** 脱敏模板，如 '张**'、'110***1234' */
  mask?: string;
  /** 直接丢弃该字段 */
  drop?: boolean;
}

export type TransformSpec =
  | { op: "stripHtml"; fields?: string[]; mode?: "all" | "list" }
  | { op: "typeCast"; field: string; to: "string" | "number" | "boolean" }
  | { op: "renameFields"; mapping: Record<string, string> }
  | {
      op: "regexExtract";
      pattern: string;
      flags?: string;
      group?: number;
      /** 替换模式：将匹配替换为该字符串（缺省为提取模式） */
      replace?: string;
      /** 作用于对象/数组元素时的字段名 */
      field?: string;
      /** 提取模式：结果写入该字段 */
      target?: string;
      mode?: "first" | "all";
    }
  | {
      op: "selectOptions";
      selectId: string;
      target: string;
      /** text-to-value: { 文本: 值 }（如教学楼）；value-to-text: { 值: 文本 }（如教室类型） */
      valueMode?: "text-to-value" | "value-to-text";
    }
  | {
      op: "dedupeMerge";
      key: string[];
      mergeField?: string;
      sortMergeField?: boolean;
    }
  | {
      op: "sort";
      by: string;
      order?: "asc" | "desc";
      parse?: "date" | "number" | "string";
      splitBy?: string;
    };

/** 远程配置清单 */
export interface ConfigManifest {
  schemaVersion: string;
  /** 当前生效的学校 */
  activeSchoolId: string;
  /** 各学校配置的清单项 */
  entries: ManifestEntry[];
  /** 可选数字签名（对 entries 的 JSON 字符串签名） */
  signature?: string;
}

export interface ManifestEntry {
  schoolId: string;
  /** 配置版本（semver） */
  version: string;
  /** 配置文件名（相对仓库根） */
  configPath: string;
  /** 配置文件的 SHA256（hex） */
  sha256: string;
  /** 发布时间（ISO 8601） */
  publishedAt: string;
}

/** 配置源（用户可导入/管理） */
export interface ConfigSource {
  id: string;
  /** 显示名称 */
  name: string;
  /** 配置文件的下载地址（HTTPS，本地文件源可为空） */
  url: string;
  /** 当前版本号（semver） */
  version: string;
  /** 是否启用 */
  enabled: boolean;
  /** 是否为内置官方源（不可删除） */
  isBuiltIn?: boolean;
  /** 最近更新时间 */
  lastUpdatedAt?: string;
  description?: string;
  /** 配置源对应的学校配置（本地导入时为完整 SchoolConfig） */
  schoolConfig?: SchoolConfig;
}

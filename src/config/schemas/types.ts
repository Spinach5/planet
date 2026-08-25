/**
 * 配置驱动请求引擎 — 配置数据模型。
 * 定义学校配置（SchoolConfig）、接口配置（EndpointConfig）与变换/脱敏规格。
 * 详见 docs/superpowers/specs/config-driven-engine-spec.md。
 */

export type AuthType = "cookie-rsa-captcha" | "jwt-bearer" | "oauth";

export type ResponseAdapterKind = "json-ret" | "html-regex" | "xml" | "csv";

export interface SchoolConfig {
  /** 配置 schema 版本，用于向前兼容（semver） */
  schemaVersion: string;
  /** 学校唯一标识，如 'hbut' */
  schoolId: string;
  /** 学校展示名 */
  name: string;
  /** 教务系统 baseUrl（覆盖 EXPO_PUBLIC_HBUT_BASE 的默认值） */
  baseUrl: string;
  /** 认证策略 */
  authStrategy: AuthType;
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

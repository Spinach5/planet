/**
 * 可配置请求引擎 — 可组合数据变换管线。
 * 持有 TransformOp 列表，按配置顺序对数据执行变换（纯函数，不依赖网络/存储）。
 * 现有 courseHelper / emptyClassRoom / ExamInfo 等清洗逻辑迁移为可声明的 TransformOp。
 */
import type { TransformSpec } from "@/config/schemas/types";
import { ConfigError } from "../errors";

export type TransformOpKind = TransformSpec["op"];

export interface TransformOp {
  readonly op: TransformOpKind;
  apply: (input: unknown, params: TransformSpec) => unknown;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** 去 HTML 标签（与原 courseHelper.stripHtml 一致） */
function stripHtmlText(value: string): string {
  return value.replace(/<[^>]*>/g, "");
}

function isRecordArray(value: unknown): value is Array<Record<string, unknown>> {
  return Array.isArray(value) && value.every((v) => asRecord(v) !== null);
}

/**
 * stripHtml — 对字符串或对象/数组的字符串字段去除 HTML 标签。
 * fields 缺省时作用于所有字符串字段。
 */
class StripHtmlOp implements TransformOp {
  readonly op = "stripHtml" as const;

  apply(input: unknown, params: TransformSpec): unknown {
    const spec = params as Extract<TransformSpec, { op: "stripHtml" }>;
    const fields = spec.fields;
    const stripOne = (value: unknown): unknown => {
      if (typeof value === "string") return stripHtmlText(value);
      return value;
    };
    const stripObject = (value: Record<string, unknown>): Record<string, unknown> => {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value)) {
        out[k] = fields ? (fields.includes(k) ? stripOne(v) : v) : stripOne(v);
      }
      return out;
    };

    if (isRecordArray(input)) return input.map(stripObject);
    if (Array.isArray(input)) {
      // 元素是字符串（mode: 'all'）或对象
      return input.map((item) => (typeof item === "string" ? stripOne(item) : stripObject(asRecord(item) ?? {})));
    }
    if (typeof input === "string") return stripOne(input);
    const record = asRecord(input);
    if (record) return stripObject(record);
    return input;
  }
}

function castValue(value: unknown, to: "string" | "number" | "boolean"): unknown {
  if (to === "number") {
    const n = Number(value);
    return Number.isNaN(n) ? 0 : n;
  }
  if (to === "boolean") return Boolean(value);
  return value == null ? "" : stringifyText(value);
}

/** 数组形式的类型强转：'1,2,3' → [1,2,3]（to=number 且含逗号时），或逐元素转换 */
function castArrayValue(value: unknown, to: "string" | "number" | "boolean"): unknown {
  if (Array.isArray(value)) return value.map((v) => castValue(v, to));
  if (to === "number" && typeof value === "string" && value.includes(",")) {
    return value
      .split(",")
      .map((part) => castValue(part.trim(), "number"));
  }
  return castValue(value, to);
}

/** 安全字符串化（仅处理标量，对象/数组返回空串） */
function stringifyText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

/**
 * typeCast — 字段类型强转。number 转换失败回落 0，string 对空值回落 ""。
 */
class TypeCastOp implements TransformOp {
  readonly op = "typeCast" as const;

  apply(input: unknown, params: TransformSpec): unknown {
    const spec = params as Extract<TransformSpec, { op: "typeCast" }>;
    const castObject = (value: Record<string, unknown>): Record<string, unknown> => {
      if (!(spec.field in value)) return value;
      return { ...value, [spec.field]: castArrayValue(value[spec.field], spec.to) };
    };
    if (isRecordArray(input)) return input.map(castObject);
    const record = asRecord(input);
    if (record) return castObject(record);
    return input;
  }
}

/**
 * renameFields — 原始字段名 → 统一字段名。
 * 先拷贝全部字段，再应用映射（映射目标覆盖同名原字段，映射源字段被移除）。
 */
class RenameFieldsOp implements TransformOp {
  readonly op = "renameFields" as const;

  apply(input: unknown, params: TransformSpec): unknown {
    const spec = params as Extract<TransformSpec, { op: "renameFields" }>;
    const renameObject = (value: Record<string, unknown>): Record<string, unknown> => {
      const out: Record<string, unknown> = { ...value };
      const toRemove = new Set<string>();
      for (const [from, to] of Object.entries(spec.mapping)) {
        if (!(from in out)) continue;
        out[to] = out[from];
        if (from !== to) toRemove.add(from);
      }
      if (toRemove.size === 0) return out;
      const cleaned: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(out)) {
        if (!toRemove.has(key)) cleaned[key] = val;
      }
      return cleaned;
    };
    if (isRecordArray(input)) return input.map(renameObject);
    const record = asRecord(input);
    if (record) return renameObject(record);
    return input;
  }
}

function buildRegExp(pattern: string, flags: string | undefined, mode?: "first" | "all"): RegExp {
  const flagStr = flags ?? (mode === "all" ? "g" : "");
  return new RegExp(pattern, flagStr);
}

/**
 * regexExtract — 正则提取（含分组）或替换。
 * - 替换模式（提供 replace）：对 field 字段（或字符串 input 本身）执行 replace。
 * - 提取模式（不提供 replace）：从字符串提取，mode='first' 返回字符串，'all' 返回 string[]。
 */
class RegexExtractOp implements TransformOp {
  readonly op = "regexExtract" as const;

  apply(input: unknown, params: TransformSpec): unknown {
    const spec = params as Extract<TransformSpec, { op: "regexExtract" }>;
    const { pattern, flags, group, replace, field, target, mode = "first" } = spec;

    if (replace !== undefined) {
      const re = buildRegExp(pattern, flags);
      const replaceField = (value: Record<string, unknown>): Record<string, unknown> => {
        if (field === undefined || !(field in value)) return value;
        const replaced = String(value[field]).replace(re, replace);
        return { ...value, [field]: replaced };
      };
      if (isRecordArray(input)) return input.map(replaceField);
      if (typeof input === "string") return input.replace(re, replace);
      const record = asRecord(input);
      if (record) return replaceField(record);
      return input;
    }

    // 提取模式
    const re = buildRegExp(pattern, flags, mode);
    const extractFromString = (text: string): unknown => {
      if (mode === "all") {
        const results: string[] = [];
        let match: RegExpExecArray | null;
        while ((match = re.exec(text)) !== null) {
          const g = group !== undefined ? match[group] : match[0];
          results.push(g);
          if (match[0].length === 0) re.lastIndex += 1; // 防死循环
        }
        return results;
      }
      const match = re.exec(text);
      if (!match) return "";
      return group !== undefined ? match[group] : match[0];
    };

    if (field !== undefined && target !== undefined) {
      const extractField = (value: Record<string, unknown>): Record<string, unknown> => {
        if (!(field in value)) return value;
        return { ...value, [target]: extractFromString(stringifyText(value[field])) };
      };
      if (isRecordArray(input)) return input.map(extractField);
      const record = asRecord(input);
      if (record) return extractField(record);
      return input;
    }

    if (typeof input === "string") return extractFromString(input);
    return input;
  }
}

const OPTION_RE = /<option\s+value="([^"]*)"[^>]*>([^<]*)<\/option>/gi;

/**
 * selectOptions — 从 HTML 中解析 <select id="..."> 的 option 列表为键值映射。
 * 对应 emptyClassRoom.ts 的 extractTeachBuilding / extractTeachBuildingCategory。
 */
class SelectOptionsOp implements TransformOp {
  readonly op = "selectOptions" as const;

  apply(input: unknown, params: TransformSpec): unknown {
    const spec = params as Extract<TransformSpec, { op: "selectOptions" }>;
    if (typeof input !== "string") return input;

    const selectMatch = new RegExp(
      `<select[^>]*id="${spec.selectId}"[^>]*>([\\s\\S]*?)<\\/select>`,
      "i",
    ).exec(input);
    const result: Record<string, string> = {};
    if (!selectMatch) return { [spec.target]: result };

    let match: RegExpExecArray | null;
    while ((match = OPTION_RE.exec(selectMatch[1])) !== null) {
      const value = match[1];
      const text = match[2].trim();
      if (value === "") continue;
      if (spec.valueMode === "value-to-text") {
        if (!(value in result)) result[value] = text;
      } else if (!(text in result)) {
        result[text] = value;
      }
    }
    return { [spec.target]: result };
  }
}

/**
 * dedupeMerge — 按复合 key 去重并合并数组字段。
 * 同 key 记录中 mergeField 值合并为数组（去重），其余字段取第一条记录。
 */
class DedupeMergeOp implements TransformOp {
  readonly op = "dedupeMerge" as const;

  apply(input: unknown, params: TransformSpec): unknown {
    const spec = params as Extract<TransformSpec, { op: "dedupeMerge" }>;
    if (!Array.isArray(input)) return input;

    const map = new Map<string, Record<string, unknown>>();
    for (const item of input) {
      const record = asRecord(item);
      if (!record) continue;
      const key = spec.key.map((k) => stringifyText(record[k])).join("\x00");
      const exist = map.get(key);
      if (!exist) {
        const base = { ...record };
        if (spec.mergeField !== undefined && spec.mergeField in base) {
          base[spec.mergeField] = [base[spec.mergeField]];
        }
        map.set(key, base);
        continue;
      }
      if (spec.mergeField !== undefined) {
        const target = exist[spec.mergeField];
        const value = record[spec.mergeField];
        const list = Array.isArray(target) ? [...target] : [target];
        if (!list.some((v) => v === value)) list.push(value);
        exist[spec.mergeField] = list;
      }
    }

    const values = Array.from(map.values());
    if (spec.mergeField !== undefined) {
      for (const record of values) {
        const list = record[spec.mergeField];
        if (Array.isArray(list) && spec.sortMergeField) {
          list.sort((a, b) => Number(a) - Number(b));
        }
      }
    }
    return values;
  }
}

function parseCompareValue(
  raw: unknown,
  spec: Extract<TransformSpec, { op: "sort" }>,
): number | string | null {
  let value = stringifyText(raw);
  if (spec.splitBy) value = value.split(spec.splitBy)[0] ?? "";
  value = value.trim();
  if (value === "") return null;

  if (spec.parse === "date") {
    const t = new Date(value).getTime();
    return Number.isNaN(t) ? null : t;
  }
  if (spec.parse === "number") {
    const n = Number(value);
    return Number.isNaN(n) ? null : n;
  }
  return value;
}

/**
 * sort — 数组排序，支持按日期/数字/字符串，splitBy 用于 '8:00~9:00' 取前段。
 * 空值/无法解析的值排最后（与 ExamInfo 原逻辑一致）。
 */
class SortOp implements TransformOp {
  readonly op = "sort" as const;

  apply(input: unknown, params: TransformSpec): unknown {
    const spec = params as Extract<TransformSpec, { op: "sort" }>;
    if (!Array.isArray(input)) return input;

    const dir = spec.order === "desc" ? -1 : 1;
    const sorted = [...input];
    sorted.sort((a, b) => {
      const ra = asRecord(a);
      const rb = asRecord(b);
      const va = ra ? parseCompareValue(ra[spec.by], spec) : null;
      const vb = rb ? parseCompareValue(rb[spec.by], spec) : null;
      if (va === null && vb === null) return 0;
      if (va === null) return 1; // a 空 → 排后
      if (vb === null) return -1;
      if (typeof va === "string" && typeof vb === "string") {
        return va.localeCompare(vb) * dir;
      }
      return (Number(va) - Number(vb)) * dir;
    });
    return sorted;
  }
}

export class TransformPipeline {
  private readonly ops = new Map<TransformOpKind, TransformOp>();

  constructor() {
    for (const op of [
      new StripHtmlOp(),
      new TypeCastOp(),
      new RenameFieldsOp(),
      new RegexExtractOp(),
      new SelectOptionsOp(),
      new DedupeMergeOp(),
      new SortOp(),
    ]) {
      this.ops.set(op.op, op);
    }
  }

  /** 按配置顺序执行变换；spec 无对应 op 时抛 ConfigError。 */
  run(input: unknown, specs: TransformSpec[]): unknown {
    let current = input;
    for (const spec of specs) {
      const op = this.ops.get(spec.op);
      if (!op) {
        throw new ConfigError(`未注册的变换操作: ${spec.op}`);
      }
      current = op.apply(current, spec);
    }
    return current;
  }
}

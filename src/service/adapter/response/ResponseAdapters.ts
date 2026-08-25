/**
 * 可配置请求引擎 — 响应格式适配器。
 * 将 axios 原始响应（responseType='text'，多为字符串）解析为统一 ParsedResponse。
 */
import type { ParsedResponse, ResponseAdapter, ParseContext } from "../types";
import { ResponseParseError } from "../errors";

/**
 * json-ret — 兼容 HBUT 的 `ret === 0` + `data` / `results` 两种结构。
 * 输入可能是字符串（axios responseType='text'）或已解析对象。
 */
export class JsonRetAdapter implements ResponseAdapter {
  readonly kind = "json-ret" as const;

  parse(raw: unknown, _context?: ParseContext): ParsedResponse {
    let json: Record<string, unknown>;
    if (typeof raw === "string") {
      const text = raw.trim();
      if (text === "") throw new ResponseParseError("响应为空");
      try {
        json = JSON.parse(text) as Record<string, unknown>;
      } catch {
        throw new ResponseParseError("响应不是合法 JSON");
      }
    } else if (typeof raw === "object" && raw !== null) {
      json = raw as Record<string, unknown>;
    } else {
      throw new ResponseParseError("响应格式异常");
    }

    const results = Array.isArray(json.results) ? json.results : undefined;
    return {
      ret: json.ret,
      data: json.data,
      results,
      total: typeof json.total === "number" ? json.total : undefined,
      raw: json,
    };
  }
}

/**
 * html-regex — 输入为 HTML 文本，直接透传 data。
 * 结构化提取由 transforms 中的 selectOptions / regexExtract 完成。
 */
export class HtmlRegexAdapter implements ResponseAdapter {
  readonly kind = "html-regex" as const;

  parse(raw: unknown, _context?: ParseContext): ParsedResponse {
    if (typeof raw !== "string") {
      throw new ResponseParseError("HTML 响应格式异常");
    }
    return { ret: 0, data: raw };
  }
}

/**
 * 未实现的适配器占位（xml / csv）。
 * 引擎保持完整 Record<ResponseAdapterKind, ResponseAdapter> 依赖注入形态。
 */
export class UnsupportedAdapter implements ResponseAdapter {
  constructor(readonly kind: "xml" | "csv") {}

  parse(_raw: unknown, _context?: ParseContext): ParsedResponse {
    throw new ResponseParseError(`响应适配器 ${this.kind} 尚未实现`);
  }
}

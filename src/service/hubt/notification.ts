// 通知中心（教务系统通知事项查询）
import cacheManager from "@/utils/cache";
import { runtimeLogger } from "@/utils/runtimeLogger";
import { hbutRequest } from "../../utils/request";

// ─── 常量配置 ─────────────────────────────────────────────

/** 筛选选项缓存 Key */
export const FILTER_OPTIONS_CACHE_KEY = "notification_filter_options";
/** 筛选选项缓存 TTL：24 小时 */
export const FILTER_OPTIONS_TTL = 24 * 60 * 60 * 1000;

/** 默认筛选选项字典（抓取失败时的降级兜底） */
export const DEFAULT_FILTER_OPTIONS = {
  typeOptions: {
    "": "全部",
    "2": "只显示已读",
    "3": "只显示未读",
    "4": "只显示申请",
    "5": "只显示收藏",
  },
  noticeTypeOptions: {
    "": "全部",
    "0": "通知",
    "1": "审批待办",
    "2": "任务",
    "10": "抄送",
  },
};

export const QUERY_FIELDS =
  "id,dqstatus,collectstatus,title,content,releaseDate,noticeTypeName";
export const PAGE_SIZE = 50;

// ─── 类型定义 ─────────────────────────────────────────────

export interface NotificationItem {
  id: string;
  title: string;
  releaseDate: string;
  noticeType: string;
  content: string;
  noticeTypeName: string;
  dqstatus: string;
  collectstatus: string;
  dataXnxq: string;
}

export interface NotificationListResult {
  list: NotificationItem[];
  page: number;
  total: number;
  totalPages: number;
}

export interface FilterOptions {
  typeOptions: Record<string, string>;
  noticeTypeOptions: Record<string, string>;
  /** 是否为降级默认选项 */
  isFallback?: boolean;
}

/** 登录态失效（返回登录页 HTML）专用错误 */
export class SessionExpiredError extends Error {
  constructor(message = "登录已过期，请重新登录") {
    super(message);
    this.name = "SessionExpiredError";
  }
}

// ─── 工具函数 ─────────────────────────────────────────────

/** 安全转字符串：null/undefined 与对象返回 ""，避免 [object Object] */
function toStr(v: unknown): string {
  if (v === undefined || v === null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return "";
}

// ─── HTML 解析与清洗（纯函数） ────────────────────────────

/** 清洗 option 文本：去标签、解码常见 HTML 实体、折叠空白 */
export function cleanOptionText(raw: unknown): string {
  return toStr(raw)
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** 从 HTML 中提取指定 id 的 <select> 下的 <option>，组装为 { value: text } 字典 */
export function parseSelectOptions(
  html: string,
  selectId: string,
): Record<string, string> | null {
  if (!html || typeof html !== "string") return null;

  const selectRe = new RegExp(
    `<select[^>]*\\bid=["']${selectId}["'][^>]*>([\\s\\S]*?)<\\/select>`,
    "i",
  );
  const block = html.match(selectRe)?.[1];
  if (!block) return null;

  const optionRe =
    /<option[^>]*\bvalue=["']([^"']*)["'][^>]*>([\s\S]*?)<\/option>/gi;
  const dict: Record<string, string> = {};
  let count = 0;

  for (const match of block.matchAll(optionRe)) {
    const value = match[1];
    const text = cleanOptionText(match[2]);
    if (text === "" && value !== "") continue; // 过滤脏数据
    dict[value] = text;
    count++;
  }

  return count === 0 ? null : dict;
}

/** 将通知正文 HTML 转为纯文本（XSS 安全，用于 Text 渲染） */
export function stripHtml(html: unknown): string {
  return toStr(html)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** 判断字符串是否为 HTML（登录态失效的启发式判断） */
function isHtmlString(str: string): boolean {
  return /^\s*</.test(str) || /<html[\s>]/i.test(str);
}

/** 解析 hbutRequest 的 text 响应，若返回 HTML 则视为登录态失效 */
function parseResponseData(data: unknown): unknown {
  if (typeof data === "string") {
    const trimmed = data.trim();
    if (trimmed.startsWith("<") || /<html[\s>]/i.test(trimmed)) {
      throw new SessionExpiredError();
    }
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed;
    }
  }
  return data;
}

// ─── 筛选选项抓取 ─────────────────────────────────────────

/** 选项抓取单飞：同一次页面生命周期内仅一次请求 */
let filterOptionsInFlight: Promise<FilterOptions> | null = null;

/** 从教务系统页面抓取筛选选项 */
async function fetchFilterOptionsFromWeb(): Promise<FilterOptions> {
  try {
    const response = await hbutRequest.get("/admin/system/tzsjx");
    if (response.status !== 200) {
      throw new Error("选项抓取网络请求失败");
    }
    const data = response.data;
    if (typeof data !== "string" || !data.trim()) {
      throw new Error("选项抓取返回非 HTML");
    }
    if (isHtmlString(data) && /login|用户名|密码/i.test(data)) {
      throw new SessionExpiredError();
    }
    const typeOptions = parseSelectOptions(data, "type");
    const noticeTypeOptions = parseSelectOptions(data, "noticeType");
    if (!typeOptions || !noticeTypeOptions) {
      throw new Error("选项解析结果为空");
    }
    return { typeOptions, noticeTypeOptions };
  } catch (error: unknown) {
    if (error instanceof SessionExpiredError) throw error;
    const msg = error instanceof Error ? error.message : toStr(error);
    throw new Error(`筛选选项抓取失败: ${msg}`, { cause: error });
  }
}

/**
 * 获取通知筛选选项字典（缓存优先，失败回退默认字典）
 * @param forceRefresh 忽略缓存强制抓取
 */
export async function getNoticeFilterOptions(
  forceRefresh = false,
): Promise<FilterOptions> {
  if (!forceRefresh) {
    const cached = await cacheManager.getAsync<FilterOptions>(
      FILTER_OPTIONS_CACHE_KEY,
    );
    if (cached) {
      runtimeLogger.info("Notification", "筛选选项缓存命中", {
        forceRefresh,
      });
      return cached;
    }
  }

  if (filterOptionsInFlight) {
    runtimeLogger.info("Notification", "筛选选项抓取进行中，复用单飞请求", {
      forceRefresh,
    });
    return filterOptionsInFlight;
  }

  filterOptionsInFlight = (async () => {
    try {
      const options = await fetchFilterOptionsFromWeb();
      await cacheManager.setAsync(
        FILTER_OPTIONS_CACHE_KEY,
        options,
        FILTER_OPTIONS_TTL,
      );
      runtimeLogger.info("Notification", "筛选选项抓取成功并写入缓存", {
        typeCount: Object.keys(options.typeOptions).length,
        noticeTypeCount: Object.keys(options.noticeTypeOptions).length,
        ttl: FILTER_OPTIONS_TTL,
      });
      return options;
    } catch (error) {
      if (error instanceof SessionExpiredError) throw error;
      runtimeLogger.error("Notification", "筛选选项抓取失败，使用默认选项", {
        error: error instanceof Error ? error.message : toStr(error),
      });
      return { ...DEFAULT_FILTER_OPTIONS, isFallback: true };
    } finally {
      filterOptionsInFlight = null;
    }
  })();

  return filterOptionsInFlight;
}

// ─── 列表查询 ─────────────────────────────────────────────

function normalizeNoticeList(json: Record<string, unknown>): {
  list: NotificationItem[];
  page: number;
  total: number;
  totalPages: number;
  ret: number;
  msg: string;
} {
  const raw = Array.isArray(json.results) ? json.results : [];
  const list: NotificationItem[] = raw.map((item) => {
    const it = item as Record<string, unknown>;
    return {
      id: toStr(it.id),
      title: toStr(it.title),
      releaseDate: toStr(it.releaseDate),
      noticeType: toStr(it.noticeType),
      content: toStr(it.content),
      noticeTypeName: toStr(it.noticeTypeName),
      dqstatus: toStr(it.dqstatus),
      collectstatus: toStr(it.collectstatus),
      dataXnxq: toStr(it.dataXnxq),
    };
  });
  return {
    list,
    page: Number(json.page) || 1,
    total: Number(json.total) || 0,
    totalPages: Number(json.totalPages) || 0,
    ret: Number(json.ret),
    msg: toStr(json.msg),
  };
}

export interface NoticeListParams {
  page?: number;
  content?: string;
  type?: string;
  noticeType?: string;
}

/**
 * 查询通知列表
 * @param params.page 页码（从 1 开始）
 * @param params.content 搜索关键词
 * @param params.type 查询类型 value（"" 表示全部）
 * @param params.noticeType 通知类型 value（"" 表示全部）
 */
export async function getNoticeList({
  page = 1,
  content = "",
  type = "",
  noticeType = "",
}: NoticeListParams = {}): Promise<NotificationListResult> {
  runtimeLogger.info("Notification", "通知列表请求发起", {
    page,
    content,
    type,
    noticeType,
  });

  const params = new URLSearchParams({
    queryFields: QUERY_FIELDS,
    "page.size": String(PAGE_SIZE),
    "page.pn": String(page),
    sort: "id",
    order: "asc",
    content: content || "",
    type: type || "",
    noticeType: noticeType || "",
  });

  const response = await hbutRequest.post(
    "/admin/system/tzsjx/ajaxList?gridtype=jqgrid",
    params.toString(),
    {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      },
    },
  );

  if (response.status !== 200) {
    runtimeLogger.error("Notification", "通知列表请求失败", {
      status: response.status,
      page,
    });
    throw new Error("通知列表请求失败：网络请求失败");
  }

  const parsed = parseResponseData(response.data);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    runtimeLogger.warn("Notification", "通知列表返回格式异常", {
      page,
      dataType: typeof parsed,
      isArray: Array.isArray(parsed),
      rawPreview: typeof parsed === "string" ? parsed.slice(0, 200) : undefined,
    });
    throw new Error("通知列表返回格式异常");
  }

  const json = parsed as Record<string, unknown>;
  if (json.ret !== 0) {
    runtimeLogger.error("Notification", "通知接口业务码非 0", {
      page,
      ret: json.ret,
      msg: toStr(json.msg),
    });
    throw new Error(
      `通知查询失败 (ret=${toStr(json.ret)}): ${toStr(json.msg)}`,
    );
  }

  const normalized = normalizeNoticeList(json);
  runtimeLogger.info("Notification", "通知列表查询成功", {
    page: normalized.page,
    totalPages: normalized.totalPages,
    total: normalized.total,
    listCount: normalized.list.length,
  });
  return normalized;
}

/**
 * 可配置请求引擎 — 统一分页策略。
 * 先以默认 pageSize 拉取 → 探测 total → 若 total > 已取数量则自动重拿（pageSize = total）。
 * 对应现有 CourseScores / trainPlan 的两段式拉全量逻辑。
 */
import type { PaginationPage, PaginationResolver } from "../types";
import type { PaginationSpec } from "@/config/schemas/types";

export class PaginationResolverImpl implements PaginationResolver {
  /**
   * @param fetchPage 闭包，(size) => Promise<PaginationPage>，内部已绑好 URL 与除 size 外的参数
   */
  async resolve(
    fetchPage: (size: number) => Promise<PaginationPage>,
    spec: PaginationSpec,
  ): Promise<unknown[]> {
    const page = await fetchPage(spec.pageSize);
    const total = page.total;

    // total 缺失视为无分页
    if (!total || total <= 0) return page.results;
    if (total <= page.results.length) return page.results;
    if (spec.maxPageSize !== undefined && total > spec.maxPageSize) {
      throw new Error(`分页大小超过限制（total=${String(total)}）`);
    }

    const full = await fetchPage(total);
    return full.results;
  }
}

import { hbutRequest } from "../../utils/request";
import { withCache } from "../utils";
import { extractCourseProperty } from "../../utils/business/hbut/extractTeachBuilding";

const fetchCourseProperty = withCache(
  async (_forceRefresh?: boolean): Promise<Record<string, string>> => {
    const loginConfig = {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        Referer: "https://jwxt.hbut.edu.cn",
        Origin: "https://jwxt.hbut.edu.cn",
      },
      responseType: "text" as const,
    };

    const response = await hbutRequest.get("/admin/xsd/studentpyfa", loginConfig);
    const html = typeof response.data === "string" ? response.data : String(response.data);

    if (typeof html !== "string" || !/<select/i.test(html)) {
      throw new Error("课程性质接口返回数据格式异常，未包含选择器");
    }

    const propertyData = extractCourseProperty(html);
    if (!propertyData || Object.keys(propertyData).length === 0) {
      throw new Error("未能解析到任何课程性质信息");
    }

    return propertyData;
  },
  {
    cacheKey: "v1_course_property",
    ttl: 24 * 60 * 60 * 1000,
  },
);

export async function getCourseProperty(forceRefresh = false): Promise<Record<string, string>> {
  return fetchCourseProperty(forceRefresh);
}
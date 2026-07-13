import { hbutRequest } from "../../utils/request";
import { withCache } from "../utils";
import { getXhid } from "./GetXhid";
import { extractTrainPlan } from "../../utils/business/hbut/trainPlanHelper";

interface TrainPlanCourse {
  kcmc: string;
  xf: string;
  zongxs: string;
  kkyxmc: string;
  sfbx: string;
  kcxz: string;
  sfsjhj: string;
  kcbh: string;
  sjzs: string;
}

const fetchTrainPlan = withCache(
  async (grade: string, kkxq: string, _forceRefresh?: boolean): Promise<TrainPlanCourse[]> => {
    const loginConfig = {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        Referer: "https://jwxt.hbut.edu.cn",
        Origin: "https://jwxt.hbut.edu.cn",
      },
    };

    const xhid = await getXhid();
    const params = new URLSearchParams();
    params.append("page.size", "50");
    params.append("page.pn", "1");
    params.append("grade", grade);
    params.append("kkxq", kkxq);
    params.append("userId", xhid);

    const response = await hbutRequest.post(
      "admin/xsd/studentpyfa/ajaxList2?gridtype=jqgrid",
      params.toString(),
      loginConfig,
    );

    if (response.status !== 200) {
      throw new Error("获取培养计划失败：网络请求失败");
    }

    const data = typeof response.data === "string"
      ? JSON.parse(response.data) as Record<string, unknown>
      : response.data as Record<string, unknown>;

    if (!data || (data.msg as string) !== "ok" || (data.ret as number) !== 0) {
      throw new Error("获取培养计划失败：接口返回异常");
    }

    const total = data.total as number;
    const results = data.results as unknown[];

    if (!results || !Array.isArray(results)) {
      return [];
    }

    if (total > results.length) {
      const fullResponse = await hbutRequest.post(
        "admin/xsd/studentpyfa/ajaxList2?gridtype=jqgrid",
        new URLSearchParams({
          "page.size": String(total),
          "page.pn": "1",
          grade,
          kkxq,
          userId: xhid,
        }).toString(),
        loginConfig,
      );

      if (fullResponse.status === 200) {
        const fullData = typeof fullResponse.data === "string"
          ? JSON.parse(fullResponse.data) as Record<string, unknown>
          : fullResponse.data as Record<string, unknown>;
        if (fullData.msg === "ok" && fullData.ret === 0) {
          return extractTrainPlan(fullData.results as unknown[] || []);
        }
      }
    }

    return extractTrainPlan(results);
  },
  {
    cacheKey: "train_plan",
    ttl: 30 * 60 * 1000,
    keyBuilder: (args) => `${args[0]}-${args[1]}` || "default",
  },
);

export async function getTrainPlan(
  grade: string,
  kkxq: string,
  forceRefresh = false,
): Promise<TrainPlanCourse[]> {
  return fetchTrainPlan(grade, kkxq, forceRefresh);
}

export type { TrainPlanCourse };
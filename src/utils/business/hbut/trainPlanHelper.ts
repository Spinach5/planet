interface RawTrainPlanItem {
  kcmc?: string;
  xf?: number | string;
  zongxs?: number | string;
  kkyxmc?: string;
  sfbx?: string;
  kcxz?: number | string;
  sfsjhj?: number | string;
  kcbh?: string;
  sjzs?: number | string;
}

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

function stripHtml(str: string): string {
  return (str || "").replace(/<[^>]*>/g, "");
}

export function extractTrainPlan(data: unknown[]): TrainPlanCourse[] {
  if (!Array.isArray(data)) return [];
  return data.map((item) => {
    const i = item as RawTrainPlanItem;
    return {
      kcmc: stripHtml(i.kcmc),
      xf: i.xf != null ? String(i.xf) : "",
      zongxs: i.zongxs != null ? String(i.zongxs) : "",
      kkyxmc: stripHtml(i.kkyxmc || ""),
      sfbx: i.sfbx || "",
      kcxz: i.kcxz != null ? String(i.kcxz) : "",
      sfsjhj: i.sfsjhj != null ? String(i.sfsjhj) : "",
      kcbh: i.kcbh || "",
      sjzs: i.sjzs != null ? String(i.sjzs) : "",
    };
  });
}
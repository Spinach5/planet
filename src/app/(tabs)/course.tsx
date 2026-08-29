import DetailModal, { type DetailItem } from "@/components/base/DetailModal";
import { MaterialIcon } from "@/components/base/MaterialIcon";
import { ThemedText } from "@/components/themed/ThemedText";
import { useTheme } from "@/hooks/use-theme";
import { getAllSchedule } from "@/service/hubt/AllSchedule";
import { getSemesterList } from "@/service/hubt/CurrentSemester";
import { getCurrentWeek } from "@/service/hubt/CurrentWeek";
import { getExtroInfo } from "@/service/hubt/ExtroInfo";
import { getAllWeek } from "@/service/hubt/GetAllWeek";
import { getTimeTable } from "@/service/hubt/GetTimeTable";
import { login } from "@/service/hubt/login";
import {
    courseCleanedToScheduleCourse,
    localCourseToScheduleCourse,
    periodSettingsToClassTimes,
} from "@/service/schedule/adapter";
import { pickAndImportScheduleFile } from "@/service/schedule/importer";
import {
    deriveStartDate,
    importFromJwxt,
} from "@/service/schedule/jwxtImporter";
import { pendingSelection, scheduleStore } from "@/service/schedule/store";
import type {
    LocalCourse,
    LocalSemester,
    PeriodSetting,
    ScheduleCourse,
    ScheduleSource,
} from "@/service/schedule/types";
import userManager from "@/service/userInfo";
import type { CourseCleaned } from "@/utils/hbut/courseHelper";
import type { ClassTime } from "@/utils/hbut/timeHelper";
import { runtimeLogger } from "@/utils/runtimeLogger";
import { useToast } from "@/utils/toast";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Dimensions,
    PanResponder,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

function getHashCode(str: string): number {
  let hash = 0;
  for (const ch of str) {
    hash = (hash << 5) - hash + ch.charCodeAt(0);
    hash |= 0;
  }
  return Math.abs(hash);
}

function getColorFromName(courseName: string): string {
  const hue = getHashCode(courseName) % 360;
  return `hsl(${String(hue)}, 70%, 55%)`;
}

function getBgFromColor(color: string): string {
  const result = /hsl\((\d+),\s*(\d+)%,\s*(\d+)%\)/.exec(color);
  if (!result) return "rgba(200,200,200,0.2)";
  const hue = parseInt(result[1]);
  return `hsl(${String(hue)}, 80%, 85%)`;
}

interface GridCourse {
  id: string;
  name: string;
  room: string;
  teacher: string;
  col: number;
  row: number;
  rowSpan: number;
  color: string;
  kcxz: string;
  xf: string;
  jxbzc: string;
  weeks: string;
  periods: string;
  weekDay: string;
  source: ScheduleSource;
  editable: boolean;
  courseId?: string;
  remark?: string;
}

interface PracticeItem {
  jxbzc: string;
  kcmc: string;
  xkrs: string;
  zcstr: string;
  zjname: string;
}

interface WeekDataItem {
  zc: string;
  rqfw?: string;
}

const WEEK_STR_MAP = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

/** 由学期起始日期推算当前处于第几周；不在 [1, totalWeeks] 内返回 null */
function deriveCurrentWeek(
  startDate: string,
  totalWeeks: number,
): number | null {
  const start = new Date(`${startDate}T00:00:00`);
  if (Number.isNaN(start.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.floor(
    (today.getTime() - start.getTime()) / (24 * 3600 * 1000),
  );
  const week = Math.floor(diffDays / 7) + 1;
  return week >= 1 && week <= totalWeeks ? week : null;
}

function computeWeekDates(
  currentWeek: number | null,
  weekDataList: WeekDataItem[],
): {
  currentMonth: number;
  weekDates: Array<{ date: number; month: number; weekStr: string }>;
} {
  const entry =
    currentWeek !== null
      ? weekDataList.find((w) => Number(w.zc) === currentWeek)
      : undefined;

  if (entry?.rqfw) {
    const [startStr] = entry.rqfw.split("-");
    const parts = startStr.split(".");
    const month = parseInt(parts[0], 10);
    const day = parseInt(parts[1], 10);
    const year = new Date().getFullYear();
    const startDate = new Date(year, month - 1, day);

    const dates: Array<{ date: number; month: number; weekStr: string }> = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + i);
      dates.push({
        date: d.getDate(),
        month: d.getMonth() + 1,
        weekStr: WEEK_STR_MAP[i],
      });
    }
    return { currentMonth: month, weekDates: dates };
  }

  const today = new Date();
  const dayOfWeek = today.getDay();
  const daysToMonday = (dayOfWeek + 6) % 7;
  const monday = new Date(today);
  monday.setDate(today.getDate() - daysToMonday);

  const fallbackDates: Array<{ date: number; month: number; weekStr: string }> =
    [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    fallbackDates.push({
      date: d.getDate(),
      month: d.getMonth() + 1,
      weekStr: WEEK_STR_MAP[i],
    });
  }
  return { currentMonth: monday.getMonth() + 1, weekDates: fallbackDates };
}

/** 本地学期：按 startDate + 周次精确计算一周日期 */
function computeWeekDatesFromStart(
  startDate: string,
  week: number,
): {
  currentMonth: number;
  weekDates: Array<{ date: number; month: number; weekStr: string }>;
} {
  const start = new Date(`${startDate}T00:00:00`);
  if (Number.isNaN(start.getTime())) {
    return computeWeekDates(week, []);
  }
  start.setDate(start.getDate() + (week - 1) * 7);
  const dates: Array<{ date: number; month: number; weekStr: string }> = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    dates.push({
      date: d.getDate(),
      month: d.getMonth() + 1,
      weekStr: WEEK_STR_MAP[i],
    });
  }
  return { currentMonth: start.getMonth() + 1, weekDates: dates };
}

// Week picker grid styles (used inside DetailModal)
const wpm = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", padding: 16, gap: 12 },
  weekItem: {
    width: "14%",
    aspectRatio: 1,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 8,
  },
  weekItemSel: { borderWidth: 2, borderColor: "#47a5fd" },
  weekText: { fontSize: 16, fontWeight: "bold" },
});

// Semester picker item styles (used inside DetailModal)
const sp = StyleSheet.create({
  item: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(128,128,128,0.15)",
  },
  itemText: { fontSize: 16 },
});

// Week header
function WeekHeader({
  currentMonth,
  weekDates,
  dayWidth,
}: {
  currentMonth: number;
  weekDates: Array<{ date: number; month: number; weekStr: string }>;
  dayWidth: number;
}) {
  const theme = useTheme();
  const todayDate = new Date();
  const isToday = (item: { date: number; month: number }): boolean =>
    item.date === todayDate.getDate() &&
    item.month === todayDate.getMonth() + 1;

  return (
    <View style={wh.container}>
      <View style={wh.row}>
        <View style={[wh.monthBox, { width: 40 }]}>
          <Text style={[wh.monthNum, { color: theme.text }]}>
            {currentMonth}
          </Text>
          <Text style={[wh.monthUnit, { color: theme.text }]}>月</Text>
        </View>
        {weekDates.map((item) => {
          const today = isToday(item);
          return (
            <View
              key={item.weekStr}
              style={[
                wh.dayBox,
                { width: dayWidth },
                today
                  ? { backgroundColor: theme.surface, borderRadius: 8 }
                  : undefined,
              ]}
            >
              <Text
                style={[
                  wh.dayNum,
                  today ? { color: "#007aff" } : { color: theme.text },
                ]}
              >
                {item.date}
              </Text>
              <Text
                style={[
                  wh.dayWeek,
                  today ? { color: "#007aff" } : { color: theme.text },
                ]}
              >
                {item.weekStr}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const wh = StyleSheet.create({
  container: { width: "100%", marginBottom: 4 },
  row: { flexDirection: "row", backgroundColor: "transparent" },
  monthBox: {
    height: 48,
    justifyContent: "center",
    alignItems: "center",
  },
  monthNum: { fontSize: 18, fontWeight: "bold" },
  monthUnit: { fontSize: 11, fontWeight: "bold" },
  dayBox: {
    height: 48,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 0,
  },
  dayNum: { fontSize: 18, fontWeight: "bold" },
  dayWeek: { fontSize: 12 },
});

function computeCourseDetailItems(course: GridCourse | null): DetailItem[] {
  if (!course) return [];
  const items: DetailItem[] = [
    { label: "课程名称", value: course.name },
    { label: "教师", value: course.teacher },
    { label: "教室", value: course.room },
  ];
  if (course.source === "jwxt") {
    items.push(
      { label: "课程性质", value: course.kcxz },
      { label: "学分", value: course.xf },
      { label: "教学班组成", value: course.jxbzc },
    );
  }
  items.push(
    { label: "周次", value: course.weeks },
    { label: "节次", value: course.periods },
    { label: "星期", value: `星期${course.weekDay}` },
  );
  if (course.remark) {
    items.push({ label: "备注", value: course.remark });
  }
  return items;
}

function TimeColumn({ timeTable }: { timeTable: ClassTime[] }) {
  const theme = useTheme();
  return (
    <View style={tc.column}>
      {timeTable.map((item) => (
        <View
          key={`time-${item.jc}`}
          style={[tc.cell, { borderBottomColor: theme.backgroundElement }]}
        >
          <Text
            style={[tc.time, { color: theme.textSecondary }]}
            numberOfLines={1}
          >
            {item.startTime}
          </Text>
          <Text style={[tc.order, { color: theme.text }]}>{item.jc}</Text>
          <Text
            style={[tc.time, { color: theme.textSecondary }]}
            numberOfLines={1}
          >
            {item.endTime}
          </Text>
        </View>
      ))}
    </View>
  );
}

const tc = StyleSheet.create({
  column: { width: 40, flexShrink: 0 },
  cell: {
    height: 62,
    justifyContent: "center",
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
    overflow: "hidden",
  },
  time: {
    fontSize: 10,
  },
  order: {
    fontSize: 15,
    fontWeight: "bold",
  },
});

// Practice notes card
function PracticeCard({ data }: { data: PracticeItem[] }) {
  const theme = useTheme();
  if (data.length === 0) {
    return (
      <View style={[pc.card, { backgroundColor: theme.surface }]}>
        <Text style={pc.empty}>无</Text>
      </View>
    );
  }

  return (
    <View style={[pc.card, { backgroundColor: theme.surface }]}>
      {data.map((item, idx) => (
        <View
          key={`${item.kcmc}-${String(idx)}`}
          style={[pc.item, { borderBottomColor: theme.backgroundElement }]}
        >
          <View style={pc.itemLeft}>
            <Text
              style={{ fontSize: 14, fontWeight: "600", color: theme.text }}
            >
              {item.kcmc}
            </Text>
            <Text style={{ fontSize: 12, color: theme.textSecondary }}>
              指导老师: {item.zjname}
            </Text>
          </View>
          <View style={pc.itemRight}>
            <Text style={{ fontSize: 12, color: theme.textSecondary }}>
              周次: {item.zcstr}
            </Text>
            <Text style={{ fontSize: 12, color: theme.textSecondary }}>
              人数: {item.xkrs}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const pc = StyleSheet.create({
  card: {
    borderRadius: 20,
    padding: 16,
    marginBottom: 8,
  },
  empty: { fontSize: 14, color: "#999", textAlign: "center", padding: 8 },
  item: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  itemLeft: { flex: 1 },
  itemRight: { alignItems: "flex-end" },
  name: { fontSize: 14, fontWeight: "600", color: "#333" },
  zj: { fontSize: 12, color: "#888", marginTop: 2 },
  meta: { fontSize: 12, color: "#888" },
});

/** 统一网格计算：jwxt 与 local 两源都先归一成 ScheduleCourse[]（Specs §3.3） */
function computeGridCourses(
  currentWeek: number,
  courses: ScheduleCourse[],
  timeTable: ClassTime[],
): GridCourse[] {
  const periodIndexMap: Record<number, number | undefined> = {};
  timeTable.forEach((item, idx) => {
    periodIndexMap[parseInt(item.jc, 10)] = idx;
  });

  const weekCourses = courses.filter((course) =>
    course.weeks.some((weekNum) => weekNum === currentWeek),
  );

  const items: GridCourse[] = [];
  for (const course of weekCourses) {
    const ex = course.extra;
    const colIndex = course.dayOfWeek - 1;
    const periods = course.periods;
    if (!periods.length) continue;
    const startPeriod = Math.min(...periods);
    const endPeriod = Math.max(...periods);
    const startRow = periodIndexMap[startPeriod];
    const endRow = periodIndexMap[endPeriod];
    if (startRow === undefined || endRow === undefined) continue;

    items.push({
      id: course.id,
      name: course.name,
      room: course.location,
      teacher: course.teacher,
      col: colIndex,
      row: startRow,
      rowSpan: endRow - startRow + 1,
      color: course.color ?? getColorFromName(course.name),
      kcxz: ex?.kcxz ?? "未知",
      xf: ex?.xf ?? "未知",
      jxbzc: ex?.jxbzc ?? "未知",
      weeks: course.weeks.join(","),
      periods: course.periods.join(","),
      weekDay: String(course.dayOfWeek),
      source: course.source,
      editable: course.editable,
      courseId: course.localCourseId,
      remark: course.remark,
    });
  }
  return items;
}

/** 空态引导（local 源且无学期，Specs §7.1.3） */
function EmptyScheduleState({
  isLoggedIn,
  importing,
  onCreate,
  onImportJson,
  onImportJwxt,
}: {
  isLoggedIn: boolean;
  importing: boolean;
  onCreate: () => void;
  onImportJson: () => void;
  onImportJwxt: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={es.container}>
      <MaterialIcon
        name="calendar-blank"
        size={64}
        color={theme.textSecondary}
      />
      <ThemedText style={es.title}>还没有课表</ThemedText>
      <ThemedText style={es.subtitle} themeColor="textSecondary">
        创建一张本地课表，或导入已有课表数据
      </ThemedText>
      <TouchableOpacity
        style={[es.primaryBtn, importing && { opacity: 0.6 }]}
        onPress={onCreate}
        disabled={importing}
      >
        <MaterialIcon name="calendar-plus" size={20} color="#fff" />
        <Text style={es.primaryBtnText}>新建课表（向导）</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[
          es.secondaryBtn,
          { borderColor: theme.primary },
          importing && { opacity: 0.6 },
        ]}
        onPress={onImportJson}
        disabled={importing}
      >
        <MaterialIcon name="file-upload-outline" size={20} color="#47a5fd" />
        <Text style={[es.secondaryBtnText, { color: theme.primary }]}>
          导入 JSON 文件
        </Text>
      </TouchableOpacity>
      {isLoggedIn ? (
        <TouchableOpacity
          style={[
            es.secondaryBtn,
            { borderColor: theme.primary },
            importing && { opacity: 0.6 },
          ]}
          onPress={onImportJwxt}
          disabled={importing}
        >
          <MaterialIcon name="download" size={20} color="#47a5fd" />
          <Text style={[es.secondaryBtnText, { color: theme.primary }]}>
            {importing ? "导入中..." : "从教务导入当前学期"}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const es = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    paddingBottom: 80,
  },
  title: { fontSize: 20, fontWeight: "700", marginTop: 16 },
  subtitle: {
    fontSize: 14,
    marginTop: 6,
    marginBottom: 28,
    textAlign: "center",
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#47a5fd",
    borderRadius: 10,
    paddingVertical: 13,
    width: "100%",
    marginBottom: 12,
  },
  primaryBtnText: { color: "#fff", fontSize: 15, fontWeight: "600" },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 13,
    width: "100%",
    marginBottom: 12,
  },
  secondaryBtnText: { fontSize: 15, fontWeight: "600" },
});

function Frame({
  gradientColors,
  children,
}: {
  gradientColors: [string, string, string];
  children: React.ReactNode;
}) {
  return (
    <View style={st.container}>
      <LinearGradient
        colors={gradientColors}
        locations={[0, 0.28, 1]}
        style={st.gradient}
      >
        <SafeAreaView style={st.safeArea} edges={["top"]}>
          {children}
        </SafeAreaView>
      </LinearGradient>
    </View>
  );
}

export default function CourseScreen() {
  const theme = useTheme();
  const { showToast } = useToast();
  const isDark = theme.background === "#000000";
  const gradientColors: [string, string, string] = isDark
    ? ["rgb(26,29,46)", "rgb(35,39,64)", "rgb(26,29,46)"]
    : ["#47a5fd", "#cce5ff", "#f2f5f9"];

  // ─── 数据源（null = 尚未决定） ───
  const [source, setSource] = useState<ScheduleSource | null>(null);
  const sourceRef = useRef<ScheduleSource | null>(null);
  useEffect(() => {
    sourceRef.current = source;
  }, [source]);

  // ─── 登录状态 ───
  const [isLoggedIn, setIsLoggedIn] = useState(userManager.checkLogin());

  // ─── 本地仓库状态 ───
  const [localSemesters, setLocalSemesters] = useState<LocalSemester[]>([]);
  const [localSemesterId, setLocalSemesterId] = useState<string | null>(null);
  const [localCourses, setLocalCourses] = useState<LocalCourse[]>([]);
  const [localPeriods, setLocalPeriods] = useState<PeriodSetting[]>([]);

  // ─── jwxt 数据状态 ───
  const [semesterList, setSemesterList] = useState<string[]>([]);
  const [currentSemester, setCurrentSemester] = useState("");
  // 用户显式选择的周（null = 未选择，由下方 currentWeek 派生默认值）
  const [selectedWeek, setSelectedWeek] = useState<number | null>(null);
  const [realCurrentWeek, setRealCurrentWeek] = useState<number | null>(null);
  const [weekList, setWeekList] = useState<number[]>([]);
  const [weekDataList, setWeekDataList] = useState<WeekDataItem[]>([]);
  const [courses, setCourses] = useState<CourseCleaned[]>([]);
  const [timeTable, setTimeTable] = useState<ClassTime[]>([]);
  const [practiceData, setPracticeData] = useState<PracticeItem[]>([]);

  // ─── UI 状态 ───
  const [selectedCourse, setSelectedCourse] = useState<GridCourse | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [showWeekPicker, setShowWeekPicker] = useState(false);
  const [showSemesterPicker, setShowSemesterPicker] = useState(false);

  // ─── 分步加载状态（jwxt） ───
  const [isLoading, setIsLoading] = useState(false);
  const [semesterError, setSemesterError] = useState<string | null>(null);
  const [frameworkError, setFrameworkError] = useState<string | null>(null);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [frameworkReady, setFrameworkReady] = useState(false);
  const [isBusy, setIsBusy] = useState(false); // 本地导入/刷新等操作

  // ─── 派生：本地学期 ───
  const activeLocalSemester = useMemo(
    () => localSemesters.find((s) => s.id === localSemesterId) ?? null,
    [localSemesters, localSemesterId],
  );
  const localTimeTable = useMemo(
    () => periodSettingsToClassTimes(localPeriods),
    [localPeriods],
  );
  const localWeekList = useMemo(
    () =>
      activeLocalSemester
        ? Array.from(
            { length: activeLocalSemester.totalWeeks },
            (_, i) => i + 1,
          )
        : [],
    [activeLocalSemester],
  );
  const localRealWeek = useMemo(
    () =>
      activeLocalSemester
        ? deriveCurrentWeek(
            activeLocalSemester.startDate,
            activeLocalSemester.totalWeeks,
          )
        : null,
    [activeLocalSemester],
  );

  // ─── 派生：统一渲染模型 ───
  const isJwxt = source === "jwxt";
  const scheduleCourses = useMemo<ScheduleCourse[]>(
    () =>
      isJwxt
        ? courses.map((c) => courseCleanedToScheduleCourse(c, currentSemester))
        : localCourses.map(localCourseToScheduleCourse),
    [isJwxt, courses, currentSemester, localCourses],
  );
  const activeTimeTable = isJwxt ? timeTable : localTimeTable;
  const activeWeekList = isJwxt ? weekList : localWeekList;
  const activeSemesterLabel = isJwxt
    ? currentSemester
    : (activeLocalSemester?.name ?? "");
  const realCurrentWeekEffective = isJwxt ? realCurrentWeek : localRealWeek;

  // ─── 派生：当前周（selectedWeek 为用户显式选择；未选/越界时自动定位） ───
  const currentWeek = useMemo<number | null>(() => {
    if (source === null) return null;
    if (source === "local") {
      if (!activeLocalSemester) return null;
      if (
        selectedWeek === null ||
        selectedWeek < 1 ||
        selectedWeek > activeLocalSemester.totalWeeks
      ) {
        return (
          deriveCurrentWeek(
            activeLocalSemester.startDate,
            activeLocalSemester.totalWeeks,
          ) ?? 1
        );
      }
      return selectedWeek;
    }
    // jwxt：周次表未加载时不展示
    if (weekList.length === 0) return null;
    if (selectedWeek !== null && weekList.includes(selectedWeek)) {
      return selectedWeek;
    }
    // 未选择/越界：优先定位服务器当前周，否则第一周
    if (realCurrentWeek !== null && weekList.includes(realCurrentWeek)) {
      return realCurrentWeek;
    }
    return weekList[0] ?? null;
  }, [source, selectedWeek, activeLocalSemester, weekList, realCurrentWeek]);

  // ─── 派生：网格课程（统一模型） ───
  const gridCourses = useMemo<GridCourse[]>(() => {
    if (source === null || currentWeek === null) return [];
    if (!activeTimeTable.length || !scheduleCourses.length) return [];
    return computeGridCourses(currentWeek, scheduleCourses, activeTimeTable);
  }, [source, currentWeek, scheduleCourses, activeTimeTable]);

  // ─── 本地仓库加载（focus 时刷新，管理页返回后实时反映） ───
  // 记录当前选中学期，focus 重载时保持选中（编辑页返回不重置到第一个学期）
  const localSemesterIdRef = useRef<string | null>(null);
  useEffect(() => {
    localSemesterIdRef.current = localSemesterId;
  }, [localSemesterId]);

  const loadLocalData = useCallback(
    async (selectSemesterId?: string | null): Promise<LocalSemester[]> => {
      const semesters = await scheduleStore.listSemesters();
      setLocalSemesters(semesters);
      let targetId = selectSemesterId ?? localSemesterIdRef.current;
      if (!targetId || !semesters.some((s) => s.id === targetId)) {
        targetId = semesters[0]?.id ?? null;
      }
      setLocalSemesterId(targetId);
      if (targetId) {
        const [periods, courseList] = await Promise.all([
          scheduleStore.getPeriods(targetId),
          scheduleStore.listCourses(targetId),
        ]);
        setLocalPeriods(periods);
        setLocalCourses(courseList);
      } else {
        setLocalPeriods([]);
        setLocalCourses([]);
      }
      return semesters;
    },
    [],
  );

  // ─── 页面焦点：检查登录 + 载入本地仓库 + 决定默认源（Specs §3.2） ───
  const prevLoggedInRef = useRef(userManager.checkLogin());
  useFocusEffect(
    useCallback(() => {
      const loggedIn = userManager.checkLogin();
      setIsLoggedIn(loggedIn);
      runtimeLogger.info(
        "Course",
        `焦点刷新: 登录=${String(loggedIn)}, source=${String(sourceRef.current)}`,
      );
      void (async () => {
        // 消费跨页选择信号：向导/导入完成后自动切到本地源并选中学期（Specs §7.4）
        const pendingId = pendingSelection.semesterId;
        pendingSelection.semesterId = null;
        const semesters = await loadLocalData(pendingId);
        if (pendingId && semesters.some((s) => s.id === pendingId)) {
          setSource("local");
          setSelectedWeek(null);
        } else if (sourceRef.current === null) {
          // 首次决定默认源
          setSource(loggedIn && semesters.length === 0 ? "jwxt" : "local");
        } else if (loggedIn && !prevLoggedInRef.current) {
          // 登录态 false→true：无本地数据时切回教务源
          if (semesters.length === 0) setSource("jwxt");
        } else if (!loggedIn && sourceRef.current === "jwxt") {
          // 登出：恒为 local
          setSource("local");
        }
        prevLoggedInRef.current = loggedIn;
      })();
    }, [loadLocalData]),
  );

  // ─── jwxt：载入指定学期的框架（周次 + 节次 + 课表 + 备注 + 当前周） ───
  const loadSemesterFramework = useCallback(
    async (semester: string, isCurrentSem: boolean) => {
      setCourses([]);
      setPracticeData([]);
      setFrameworkReady(false);
      setFrameworkError(null);
      setScheduleError(null);
      setIsLoading(true);

      try {
        runtimeLogger.info("Course", `获取周次与节次时间, xnxq=${semester}`);
        const [weekData, timeData] = await Promise.all([
          getAllWeek(semester),
          getTimeTable(semester),
        ]);

        const weeksNum = weekData.map((w: { zc: string }) =>
          parseInt(w.zc, 10),
        );
        setWeekList(weeksNum);
        setWeekDataList(weekData as WeekDataItem[]);
        setTimeTable(timeData);
        setFrameworkReady(true);
        runtimeLogger.info(
          "Course",
          `框架完成: ${String(weeksNum.length)}周, ${String(timeData.length)}节课`,
        );

        // 课表（可能未公布，不影响备注）
        try {
          const scheduleData = await getAllSchedule(false, semester);
          setCourses(scheduleData);
          setScheduleError(null);
        } catch (err) {
          runtimeLogger.error("Course", "课表获取失败: 课表未公布", err);
          setScheduleError("该学年学期课表还未公布");
          setCourses([]);
        }

        // 备注（独立于课表）
        try {
          const extroData = await getExtroInfo(semester);
          setPracticeData(extroData);
        } catch (err) {
          runtimeLogger.warn("Course", "获取备注信息失败", err);
        }

        // 定位当前周（realCurrentWeek 驱动 currentWeek 派生）
        try {
          if (isCurrentSem) {
            const serverWeek = await getCurrentWeek();
            setRealCurrentWeek(serverWeek);
          } else {
            setRealCurrentWeek(null);
          }
        } catch (err) {
          runtimeLogger.warn("Course", "获取当前周失败, 使用默认第1周", err);
        }
      } catch (err) {
        runtimeLogger.error("Course", "获取排课周数或节次失败", err);
        setFrameworkError("获取排课周数或节次失败");
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  // ─── jwxt 初始化：首次切到教务源时执行 ───
  const jwxtInitialized = useRef(false);
  useEffect(() => {
    if (!isLoggedIn || source !== "jwxt") return;
    if (jwxtInitialized.current) return;
    jwxtInitialized.current = true;

    void (async () => {
      setIsLoading(true);
      try {
        runtimeLogger.info("Course", "初始化: 获取当前学年学期");
        const list = await getSemesterList();
        setSemesterList(list);
        if (list.length > 0) {
          const latest = list[list.length - 1];
          setCurrentSemester(latest);
          await loadSemesterFramework(latest, true);
        }
      } catch (err) {
        runtimeLogger.error("Course", "获取学年学期失败", err);
        setSemesterError("获取学期失败");
        setIsLoading(false);
      }
    })();
  }, [isLoggedIn, source, loadSemesterFramework]);

  // Keep swipe-accessible refs in sync
  const weekListRef = useRef<number[]>([]);
  weekListRef.current = activeWeekList;
  const currentWeekRef = useRef<number | null>(null);
  currentWeekRef.current = currentWeek;
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  // PanResponder for horizontal swipe to change weeks
  const weekSwipeResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_e, gs) => {
        return Math.abs(gs.dx) > 20 && Math.abs(gs.dx) > Math.abs(gs.dy) * 1.5;
      },
      onPanResponderRelease: (_e, gs) => {
        const list = weekListRef.current;
        const week = currentWeekRef.current;
        if (list.length === 0 || week === null) return;
        const curIdx = list.indexOf(week);
        if (gs.dx < -40) {
          if (curIdx < list.length - 1) {
            setSelectedWeek(list[curIdx + 1]);
          } else {
            showToastRef.current({
              message: "已到达最后一周",
              type: "warning",
            });
          }
        } else if (gs.dx > 40) {
          if (curIdx > 0) {
            setSelectedWeek(list[curIdx - 1]);
          } else {
            showToastRef.current({ message: "已到达第一周", type: "warning" });
          }
        }
      },
    }),
  ).current;

  // ─── jwxt 学期切换 ───
  const handleJwxtSemesterChange = useCallback(
    (sem: string) => {
      setShowSemesterPicker(false);
      const isCurrentSem = sem === semesterList[semesterList.length - 1];
      setCurrentSemester(sem);
      setSelectedWeek(null);
      setRealCurrentWeek(null);
      runtimeLogger.info("Course", `学期切换: ${sem}`);
      void loadSemesterFramework(sem, isCurrentSem);
    },
    [semesterList, loadSemesterFramework],
  );

  // ─── 本地学期切换 ───
  const handleLocalSemesterChange = useCallback(
    (id: string) => {
      setShowSemesterPicker(false);
      setLocalSemesterId(id);
      setSelectedWeek(null);
      setRealCurrentWeek(null);
      void loadLocalData(id);
    },
    [loadLocalData],
  );

  // ─── 源切换（仅登录时可用） ───
  const handleToggleSource = useCallback(() => {
    setSource((prev) => (prev === "jwxt" ? "local" : "jwxt"));
  }, []);

  // ─── 导入 JSON 文件 ───
  const handleImportJson = useCallback(async () => {
    setIsBusy(true);
    try {
      const result = await pickAndImportScheduleFile();
      if (!result) return;
      showToast({
        message: result.merged
          ? `已合并到学期「${result.semesterName}」`
          : `已导入学期「${result.semesterName}」`,
        type: "success",
      });
      await loadLocalData(result.semesterId);
      setSource("local");
      setSelectedWeek(null);
    } catch (err) {
      runtimeLogger.error("Course", "导入 JSON 失败", err);
      showToast({
        message: err instanceof Error ? err.message : "导入失败",
        type: "error",
      });
    } finally {
      setIsBusy(false);
    }
  }, [loadLocalData, showToast]);

  // ─── 从教务导入当前学期（Specs §8.2） ───
  const handleImportFromJwxt = useCallback(async () => {
    setIsBusy(true);
    try {
      // 快路径：教务源数据已加载时直接复用；否则按需拉取（带缓存）
      let semName = currentSemester;
      let semCourses = courses;
      let semTimeTable = timeTable;
      let semWeekData: WeekDataItem[] = weekDataList;
      if (!isJwxt || !semName || !semCourses.length || !semTimeTable.length) {
        const list = await getSemesterList();
        semName = list[list.length - 1] ?? "";
        if (!semName) throw new Error("无法获取当前教务学期");
        const [wk, tt, sc] = await Promise.all([
          getAllWeek(semName),
          getTimeTable(semName),
          getAllSchedule(false, semName),
        ]);
        semWeekData = wk as WeekDataItem[];
        semTimeTable = tt;
        semCourses = sc;
      }

      const weeksFromData = semWeekData.map((w) => parseInt(w.zc, 10));
      const totalWeeks = Math.max(1, ...weeksFromData, 1);
      const startDate = deriveStartDate(semName, semWeekData[0]?.rqfw);
      const { semester } = await importFromJwxt({
        semesterName: semName,
        startDate,
        totalWeeks,
        courses: semCourses,
        timeTable: semTimeTable,
      });
      showToast({
        message: `已导入「${semester.name}」到本地课表`,
        type: "success",
      });
      await loadLocalData(semester.id);
      setSource("local");
      setSelectedWeek(null);
    } catch (err) {
      runtimeLogger.error("Course", "从教务导入失败", err);
      showToast({
        message: err instanceof Error ? err.message : "从教务导入失败",
        type: "error",
      });
    } finally {
      setIsBusy(false);
    }
  }, [
    isJwxt,
    currentSemester,
    courses,
    timeTable,
    weekDataList,
    loadLocalData,
    showToast,
  ]);

  // ─── 刷新 ───
  const handleRefresh = useCallback(() => {
    if (source === null) return;
    // local 源：重读本地仓库
    if (source === "local") {
      setIsBusy(true);
      void (async () => {
        try {
          await loadLocalData(localSemesterId);
          showToast({ message: "已刷新", type: "success" });
        } catch (err) {
          runtimeLogger.error("Course", "本地刷新失败", err);
          showToast({ message: "刷新失败", type: "error" });
        } finally {
          setIsBusy(false);
        }
      })();
      return;
    }

    // jwxt 源：重新拉取课表与备注
    if (!currentSemester) return;
    setIsLoading(true);
    runtimeLogger.info("Course", "手动刷新: 重新获取课表与备注");

    const refreshData = async () => {
      try {
        const scheduleData = await getAllSchedule(true, currentSemester);
        setCourses(scheduleData);
        setScheduleError(null);
      } catch (err) {
        runtimeLogger.error("Course", "刷新: 课表获取失败", err);
        setScheduleError("该学年学期课表还未公布");
        setCourses([]);
      }
      try {
        const extroData = await getExtroInfo(currentSemester);
        setPracticeData(extroData);
      } catch (err) {
        runtimeLogger.warn("Course", "刷新: 备注获取失败", err);
      }
    };

    void (async () => {
      try {
        await refreshData();
        showToast({ message: "刷新成功", type: "success" });
      } catch (err) {
        runtimeLogger.error("Course", "刷新失败", err);

        // Try auto re-login
        const { stuId, password } = userManager.getAccount();
        if (stuId && password) {
          runtimeLogger.info("Course", "尝试自动重新登录恢复会话...");
          try {
            const loginResult = await login(stuId, password);
            if (loginResult.success) {
              runtimeLogger.info("Course", "自动重新登录成功，重试刷新");
              await refreshData();
              showToast({ message: "刷新成功", type: "success" });
              return;
            }
            runtimeLogger.warn(
              "Course",
              `自动重新登录失败: ${loginResult.message}`,
            );
          } catch (reloginErr) {
            runtimeLogger.error("Course", "自动重新登录异常", reloginErr);
          }
        } else {
          runtimeLogger.warn("Course", "无可用登录凭据，无法自动恢复会话");
        }

        showToast({ message: "刷新失败，请尝试重新登录", type: "error" });
      } finally {
        setIsLoading(false);
      }
    })();
  }, [source, localSemesterId, currentSemester, loadLocalData, showToast]);

  // ─── 计算渲染参数 ───
  const dayWidth = (SCREEN_WIDTH - 40) / 7;
  const weekDates = useMemo(() => {
    if (source === "local" && activeLocalSemester && currentWeek !== null) {
      return computeWeekDatesFromStart(
        activeLocalSemester.startDate,
        currentWeek,
      );
    }
    return computeWeekDates(currentWeek, weekDataList);
  }, [source, activeLocalSemester, currentWeek, weekDataList]);
  const CELL_H = 62;
  const gridHeight = activeTimeTable.length * CELL_H;

  // ═══════════════════════════════════════════════════════════════
  // 渲染逻辑
  // ═══════════════════════════════════════════════════════════════

  // 源尚未决定：短暂加载态
  if (source === null) {
    return (
      <Frame gradientColors={gradientColors}>
        <View style={st.center}>
          <ThemedText style={st.loadText} themeColor="textSecondary">
            加载课表中...
          </ThemedText>
        </View>
      </Frame>
    );
  }

  // 空态引导：local 源且无学期（取代原 LoginPrompt 死路）
  if (source === "local" && localSemesters.length === 0) {
    return (
      <Frame gradientColors={gradientColors}>
        <View style={st.header}>
          <TouchableOpacity
            style={[st.btn, { backgroundColor: theme.surface }]}
            onPress={() => router.push("/course/manage")}
          >
            <MaterialIcon name="pencil" size={18} color="#47a5fd" />
          </TouchableOpacity>
          {isLoggedIn ? (
            <TouchableOpacity
              style={[st.btn, { backgroundColor: theme.surface }]}
              onPress={handleToggleSource}
            >
              <MaterialIcon
                name="swap-horizontal"
                size={16}
                color={theme.textSecondary}
              />
              <ThemedText style={st.btnText}>本地</ThemedText>
            </TouchableOpacity>
          ) : null}
        </View>
        <EmptyScheduleState
          isLoggedIn={isLoggedIn}
          importing={isBusy}
          onCreate={() => router.push("/course/wizard")}
          onImportJson={() => {
            void handleImportJson();
          }}
          onImportJwxt={() => {
            void handleImportFromJwxt();
          }}
        />
      </Frame>
    );
  }

  // jwxt：获取学期失败
  if (source === "jwxt" && semesterError) {
    return (
      <Frame gradientColors={gradientColors}>
        <View style={st.center}>
          <ThemedText style={st.loadText} themeColor="textSecondary">
            {semesterError}
          </ThemedText>
        </View>
      </Frame>
    );
  }

  // jwxt：获取排课周数或节次失败
  if (source === "jwxt" && frameworkError) {
    return (
      <Frame gradientColors={gradientColors}>
        <View style={st.center}>
          <ThemedText style={st.loadText} themeColor="textSecondary">
            {frameworkError}
          </ThemedText>
        </View>
      </Frame>
    );
  }

  // jwxt：框架加载中
  if (source === "jwxt" && !frameworkReady && isLoading) {
    return (
      <Frame gradientColors={gradientColors}>
        <View style={st.center}>
          <ThemedText style={st.loadText} themeColor="textSecondary">
            加载课表中...
          </ThemedText>
        </View>
      </Frame>
    );
  }

  // ═══════════════════════════════════════════════════════════════
  // 主布局（header + weekHeader + 时间轴 + 网格）
  // ═══════════════════════════════════════════════════════════════
  return (
    <Frame gradientColors={gradientColors}>
      {/* Header: manage | source | semester | week | refresh */}
      <View style={st.header}>
        <TouchableOpacity
          style={[st.btn, { backgroundColor: theme.surface }]}
          onPress={() => router.push("/course/manage")}
        >
          <MaterialIcon name="pencil" size={18} color="#47a5fd" />
        </TouchableOpacity>
        {isLoggedIn ? (
          <TouchableOpacity
            style={[st.btn, { backgroundColor: theme.surface }]}
            onPress={handleToggleSource}
          >
            <MaterialIcon
              name="swap-horizontal"
              size={16}
              color={theme.textSecondary}
            />
            <ThemedText style={st.btnText}>
              {source === "jwxt" ? "教务" : "本地"}
            </ThemedText>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          style={[st.btn, st.semesterBtn, { backgroundColor: theme.surface }]}
          onPress={() => setShowSemesterPicker(true)}
        >
          <ThemedText style={st.btnText} numberOfLines={1}>
            {activeSemesterLabel || "学期"}
          </ThemedText>
          <MaterialIcon
            name="chevron-down"
            size={14}
            color={theme.textSecondary}
          />
        </TouchableOpacity>
        <TouchableOpacity
          style={[st.btn, st.weekBtn, { backgroundColor: theme.surface }]}
          onPress={() => setShowWeekPicker(true)}
        >
          <ThemedText style={st.btnText}>第{currentWeek ?? "-"}周</ThemedText>
          <MaterialIcon
            name="chevron-down"
            size={14}
            color={theme.textSecondary}
          />
        </TouchableOpacity>
        <TouchableOpacity
          style={[st.btn, { backgroundColor: theme.surface }]}
          onPress={handleRefresh}
          disabled={isLoading || isBusy}
        >
          {isLoading || isBusy ? (
            <ActivityIndicator size="small" color="#47a5fd" />
          ) : (
            <MaterialIcon name="refresh" size={20} color="#47a5fd" />
          )}
        </TouchableOpacity>
      </View>

      <WeekHeader
        currentMonth={weekDates.currentMonth}
        weekDates={weekDates.weekDates}
        dayWidth={dayWidth}
      />

      {/* Outer vertical scroll: grid + notes */}
      <ScrollView
        style={st.outerScroll}
        contentContainerStyle={st.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Grid area */}
        <View style={st.tableH}>
          <View style={{ flexDirection: "row" }}>
            <TimeColumn timeTable={activeTimeTable} />

            {/* Swipe detector + grid content */}
            <View
              style={{
                width: dayWidth * 7,
                height: gridHeight || 200,
                position: "relative",
              }}
              {...weekSwipeResponder.panHandlers}
            >
              {source === "jwxt" && scheduleError ? (
                <View style={st.gridError}>
                  <ThemedText
                    style={st.gridErrorText}
                    themeColor="textSecondary"
                  >
                    {scheduleError}
                  </ThemedText>
                </View>
              ) : source === "jwxt" && isLoading && !courses.length ? (
                <View style={st.gridError}>
                  <ActivityIndicator size="small" color="#47a5fd" />
                </View>
              ) : source === "local" && !activeTimeTable.length ? (
                <View style={st.gridError}>
                  <ThemedText
                    style={st.gridErrorText}
                    themeColor="textSecondary"
                  >
                    该学期还没有节次表，点左上角铅笔进入「管理课表」添加
                  </ThemedText>
                </View>
              ) : (
                /* Course cards */
                gridCourses.map((course) => (
                  <TouchableOpacity
                    key={course.id}
                    style={[
                      st.courseCard,
                      {
                        left: course.col * dayWidth + 2,
                        top: course.row * CELL_H + 2,
                        width: dayWidth - 4,
                        height: course.rowSpan * CELL_H - 4,
                        backgroundColor: getBgFromColor(course.color),
                      },
                    ]}
                    onPress={() => {
                      setSelectedCourse(course);
                      setShowDetail(true);
                    }}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[st.courseName, { color: course.color }]}
                      numberOfLines={3}
                    >
                      {course.name}
                    </Text>
                    <Text
                      style={[st.courseRoom, { color: course.color }]}
                      numberOfLines={2}
                    >
                      {course.room}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </View>
          </View>
        </View>

        {/* Practice notes (jwxt only) */}
        {source === "jwxt" && !isLoading ? (
          <View style={st.remarkSection}>
            <ThemedText style={st.remarkTitle}>备注</ThemedText>
            <PracticeCard data={practiceData} />
          </View>
        ) : null}
      </ScrollView>

      <DetailModal
        visible={showWeekPicker}
        title="选择周数"
        onClose={() => setShowWeekPicker(false)}
      >
        <View style={wpm.grid}>
          {activeWeekList.map((week) => {
            const isSelected = (currentWeek ?? 1) === week;
            return (
              <TouchableOpacity
                key={week}
                style={[
                  wpm.weekItem,
                  {
                    backgroundColor: isSelected ? theme.surface : theme.primary,
                  },
                  isSelected ? wpm.weekItemSel : undefined,
                ]}
                onPress={() => {
                  setShowWeekPicker(false);
                  setSelectedWeek(week);
                  runtimeLogger.info("Course", `周次切换: 第${String(week)}周`);
                }}
              >
                <Text
                  style={[
                    wpm.weekText,
                    { color: isSelected ? theme.primary : "#fff" },
                  ]}
                >
                  {week}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </DetailModal>
      <DetailModal
        visible={showSemesterPicker}
        title="选择学期"
        onClose={() => setShowSemesterPicker(false)}
      >
        <View>
          {source === "jwxt"
            ? semesterList.map((sem) => {
                const selected = currentSemester === sem;
                return (
                  <TouchableOpacity
                    key={sem}
                    style={[
                      sp.item,
                      selected && {
                        backgroundColor: theme.backgroundSelected,
                      },
                    ]}
                    onPress={() => handleJwxtSemesterChange(sem)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        sp.itemText,
                        { color: theme.text },
                        selected && {
                          color: theme.primary,
                          fontWeight: "700",
                        },
                      ]}
                    >
                      {sem}
                    </Text>
                    {selected ? (
                      <MaterialIcon
                        name="check"
                        size={18}
                        color={theme.primary}
                      />
                    ) : null}
                  </TouchableOpacity>
                );
              })
            : localSemesters.map((sem) => {
                const selected = sem.id === localSemesterId;
                return (
                  <TouchableOpacity
                    key={sem.id}
                    style={[
                      sp.item,
                      selected && {
                        backgroundColor: theme.backgroundSelected,
                      },
                    ]}
                    onPress={() => handleLocalSemesterChange(sem.id)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        sp.itemText,
                        { color: theme.text },
                        selected && {
                          color: theme.primary,
                          fontWeight: "700",
                        },
                      ]}
                    >
                      {sem.name}
                    </Text>
                    {selected ? (
                      <MaterialIcon
                        name="check"
                        size={18}
                        color={theme.primary}
                      />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
        </View>
      </DetailModal>
      <DetailModal
        visible={showDetail}
        title="课程信息"
        items={computeCourseDetailItems(selectedCourse)}
        onClose={() => setShowDetail(false)}
      >
        {selectedCourse?.editable && selectedCourse.courseId ? (
          <TouchableOpacity
            style={st.editBtn}
            onPress={() => {
              setShowDetail(false);
              router.push({
                pathname: "/course/course-edit",
                params: {
                  semesterId: localSemesterId ?? "",
                  courseId: selectedCourse.courseId,
                },
              });
            }}
          >
            <Text style={st.editBtnText}>编辑课程</Text>
          </TouchableOpacity>
        ) : null}
        {selectedCourse && !selectedCourse.editable && isLoggedIn ? (
          <ThemedText style={st.importHint} themeColor="textSecondary">
            教务课表不可直接编辑，切换到「教务」源点刷新旁按钮可导入本地后编辑
          </ThemedText>
        ) : null}
      </DetailModal>
      {/* 悬浮返回本周按钮 */}
      {realCurrentWeekEffective !== null &&
      currentWeek !== null &&
      currentWeek !== realCurrentWeekEffective &&
      activeWeekList.includes(realCurrentWeekEffective) ? (
        <TouchableOpacity
          style={st.fabBtn}
          onPress={() => setSelectedWeek(realCurrentWeekEffective)}
          activeOpacity={0.8}
        >
          <MaterialIcon name="arrow-left" size={18} color="#fff" />
        </TouchableOpacity>
      ) : null}
    </Frame>
  );
}

const st = StyleSheet.create({
  gradient: { flex: 1 },
  safeArea: { flex: 1 },
  container: { flex: 1 },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadText: { marginTop: 12, fontSize: 16 },
  header: {
    flexDirection: "row",
    paddingHorizontal: 4,
    paddingVertical: 6,
    marginBottom: 8,
    gap: 8,
    alignItems: "center",
  },
  btn: {
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  semesterBtn: { flexShrink: 1, minWidth: 0 },
  weekBtn: { flexShrink: 0 },
  btnText: { fontSize: 14, fontWeight: "bold", flexShrink: 1 },
  outerScroll: { flex: 1 },
  scrollContent: { paddingBottom: 100 },
  tableH: { flexGrow: 0 },
  gridError: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  gridErrorText: {
    fontSize: 14,
    textAlign: "center",
    paddingHorizontal: 16,
  },
  courseCard: {
    position: "absolute",
    borderRadius: 2,
    padding: 5,
    overflow: "hidden",
    zIndex: 2,
  },
  courseName: {
    fontWeight: "bold",
    fontSize: 8,
    lineHeight: 12,
    marginBottom: 4,
  },
  courseRoom: { fontSize: 8, marginTop: "auto" },
  remarkSection: { paddingHorizontal: 12, paddingVertical: 20 },
  fabBtn: {
    position: "absolute",
    bottom: 100,
    right: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#47a5fd",
    justifyContent: "center",
    alignItems: "center",
    elevation: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
  },
  remarkTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 10,
  },
  editBtn: {
    margin: 16,
    backgroundColor: "#47a5fd",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  editBtnText: { color: "#fff", fontSize: 15, fontWeight: "600" },
  importHint: {
    fontSize: 12,
    textAlign: "center",
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
});

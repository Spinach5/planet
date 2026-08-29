/**
 * 课程编辑页（Specs §7.3）。
 * params: semesterId（必填）+ courseId（可选，缺省为新建）。
 * 保存校验 §4.3，失败 toast 字段错误；成功 toast「已保存」并返回。
 */
import { MaterialIcon } from "@/components/base/MaterialIcon";
import { PageHeader } from "@/components/business/PageHeader";
import {
    CourseForm,
    emptyCourseForm,
    type CourseFormValue,
} from "@/components/business/CourseForm";
import { ThemedText } from "@/components/themed/ThemedText";
import { useTheme } from "@/hooks/use-theme";
import { scheduleStore } from "@/service/schedule/store";
import type {
    LocalSemester,
    PeriodSetting,
} from "@/service/schedule/types";
import { runtimeLogger } from "@/utils/runtimeLogger";
import { useToast } from "@/utils/toast";
import { LinearGradient } from "expo-linear-gradient";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { validateCourseInput } from "@/service/schedule/validate";

const PRIMARY = "#47a5fd";

function errMsg(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export default function CourseEditPage() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const params = useLocalSearchParams<{
    semesterId?: string;
    courseId?: string;
  }>();
  const semesterId =
    typeof params.semesterId === "string" ? params.semesterId : undefined;
  const courseIdParam =
    typeof params.courseId === "string" ? params.courseId : undefined;

  const isDark = theme.background === "#000000";
  const gradientColors = isDark
    ? (["rgb(26,29,46)", "rgb(35,39,64)", "rgb(26,29,46)"] as const)
    : (["#47a5fd", "#cce5ff", "#f2f5f9"] as const);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [semester, setSemester] = useState<LocalSemester | null>(null);
  const [periodList, setPeriodList] = useState<PeriodSetting[]>([]);
  const [courseId, setCourseId] = useState<string | null>(null);
  const [form, setForm] = useState<CourseFormValue>(emptyCourseForm);
  const [saving, setSaving] = useState(false);

  // 仅在进入页面时加载一次（params 在页面存活期间不变）
  useEffect(() => {
    void (async () => {
      try {
        const sems = await scheduleStore.listSemesters();
        const sem = sems.find((s) => s.id === semesterId);
        if (!sem) {
          setLoadError("学期不存在或已被删除");
          return;
        }
        setSemester(sem);
        const p = await scheduleStore.getPeriods(sem.id);
        setPeriodList(p);
        if (courseIdParam) {
          const list = await scheduleStore.listCourses(sem.id);
          const c = list.find((x) => x.id === courseIdParam);
          if (!c) {
            setLoadError("课程不存在或已被删除");
            return;
          }
          setCourseId(c.id);
          setForm({
            name: c.name,
            teacher: c.teacher,
            location: c.location,
            dayOfWeek: c.dayOfWeek,
            periods: [...c.periods],
            weeks: [...c.weeks],
            remark: c.remark ?? "",
          });
        }
      } catch (err) {
        runtimeLogger.error("CourseEdit", "加载课程数据失败", err);
        setLoadError("加载失败，请返回重试");
      } finally {
        setLoading(false);
      }
    })();
  }, [semesterId, courseIdParam]);

  const onSave = useCallback(async () => {
    if (!semester) return;
    const sortedPeriods = [...form.periods].sort((a, b) => a - b);
    const sortedWeeks = [...form.weeks].sort((a, b) => a - b);
    const errors = validateCourseInput(
      {
        name: form.name,
        dayOfWeek: form.dayOfWeek,
        periods: sortedPeriods,
        weeks: sortedWeeks,
      },
      { periods: periodList, totalWeeks: semester.totalWeeks },
    );
    if (errors.length > 0) {
      showToast({
        message: errors.map((e) => e.message).join("；"),
        type: "error",
      });
      return;
    }

    setSaving(true);
    const remark = form.remark.trim();
    const base = {
      name: form.name.trim(),
      teacher: form.teacher.trim(),
      location: form.location.trim(),
      dayOfWeek: form.dayOfWeek,
      periods: sortedPeriods,
      weeks: sortedWeeks,
      ...(remark ? { remark } : {}),
    };
    try {
      if (courseId) {
        await scheduleStore.updateCourse(courseId, base);
      } else {
        await scheduleStore.createCourse({ ...base, semesterId: semester.id });
      }
      showToast({ message: "已保存", type: "success" });
      router.back();
    } catch (err) {
      runtimeLogger.warn("CourseEdit", "保存课程失败", err);
      showToast({ message: errMsg(err, "保存失败"), type: "error" });
    } finally {
      setSaving(false);
    }
  }, [semester, form, periodList, courseId, showToast]);

  const title = courseId ? "编辑课程" : "新建课程";
  const noPeriods = periodList.length === 0;

  return (
    <View style={st.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <LinearGradient
        colors={gradientColors}
        locations={[0, 0.28, 1]}
        style={[st.gradient, { paddingTop: insets.top + 8 }]}
      >
        <PageHeader title={title} />

        {loading ? (
          <View style={st.center}>
            <ActivityIndicator size="large" color={PRIMARY} />
          </View>
        ) : loadError || !semester ? (
          <View style={st.center}>
            <MaterialIcon name="alert-circle-outline" size={48} color={theme.textSecondary} />
            <ThemedText style={st.errorText} themeColor="textSecondary">
              {loadError ?? "加载失败"}
            </ThemedText>
          </View>
        ) : (
          <>
            <ScrollView
              style={st.scrollView}
              contentContainerStyle={st.content}
              keyboardShouldPersistTaps="handled"
            >
              <View style={[st.card, { backgroundColor: theme.surface }]}>
                <ThemedText style={st.semTitle}>{semester.name}</ThemedText>
                <ThemedText style={st.semMeta} themeColor="textSecondary">
                  {semester.startDate} · 共 {semester.totalWeeks} 周
                </ThemedText>
              </View>

              <View style={[st.formCard, { backgroundColor: theme.surface }]}>
                <CourseForm
                  value={form}
                  onChange={setForm}
                  periodList={periodList}
                  totalWeeks={semester.totalWeeks}
                />
              </View>
            </ScrollView>

            <View style={[st.footer, { backgroundColor: theme.background }]}>
              {noPeriods ? (
                <ThemedText style={st.footerHint} themeColor="textSecondary">
                  该学期还没有节次表，请先到「管理课表」设置
                </ThemedText>
              ) : null}
              <TouchableOpacity
                style={[st.saveBtn, (saving || noPeriods) && { opacity: 0.5 }]}
                onPress={() => {
                  void onSave();
                }}
                disabled={saving || noPeriods}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <MaterialIcon name="check" size={18} color="#fff" />
                )}
                <Text style={st.saveBtnText}>保存</Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </LinearGradient>
    </View>
  );
}

const st = StyleSheet.create({
  container: { flex: 1 },
  gradient: { flex: 1 },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  errorText: { fontSize: 15, marginTop: 12 },
  scrollView: { flex: 1 },
  content: { paddingHorizontal: 12, paddingBottom: 24 },

  card: {
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
  },
  semTitle: { fontSize: 16, fontWeight: "700" },
  semMeta: { fontSize: 12, marginTop: 2 },

  formCard: {
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
  },

  footer: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  footerHint: { fontSize: 12, textAlign: "center", marginBottom: 8 },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: PRIMARY,
    borderRadius: 10,
    paddingVertical: 13,
  },
  saveBtnText: { color: "#fff", fontSize: 15, fontWeight: "600" },
});

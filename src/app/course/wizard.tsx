/**
 * 引导式创建课表向导（Specs §7.4）。
 * 三步：学期 → 节次表 → 课程（可连续添加）；每步校验后放行。
 * 中途自动保存草稿到 AsyncStorage（planet.schedule.draft），完成时清除。
 */
import { MaterialIcon } from "@/components/base/MaterialIcon";
import {
    CourseForm,
    emptyCourseForm,
    hasCourseFormContent,
    type CourseFormValue,
} from "@/components/business/CourseForm";
import { PageHeader } from "@/components/business/PageHeader";
import {
    buildDefaultTemplate,
    PeriodTableEditor,
} from "@/components/business/PeriodTableEditor";
import { ThemedText } from "@/components/themed/ThemedText";
import { useTheme } from "@/hooks/use-theme";
import { generateId } from "@/service/schedule/id";
import { pendingSelection, scheduleStore } from "@/service/schedule/store";
import type { PeriodSetting } from "@/service/schedule/types";
import {
    validateCourseInput,
    validatePeriods,
    validateSemesterInput,
} from "@/service/schedule/validate";
import { runtimeLogger } from "@/utils/runtimeLogger";
import { useToast } from "@/utils/toast";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";
import { router, Stack } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const PRIMARY = "#47a5fd";
const DRAFT_KEY = "planet.schedule.draft";

type WizardStep = 1 | 2 | 3;

const STEP_LABELS: Record<WizardStep, string> = {
  1: "学期信息",
  2: "节次表",
  3: "添加课程",
};

interface DraftCourse extends CourseFormValue {
  key: string;
}

interface WizardDraft {
  step: WizardStep;
  semesterName?: string;
  semesterStartDate?: string;
  semesterTotalWeeks?: string;
  periods: PeriodSetting[];
  courses: DraftCourse[];
  current?: CourseFormValue | null;
}

function errMsg(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

function isWizardDraft(v: unknown): v is WizardDraft {
  if (typeof v !== "object" || v === null) return false;
  const rec = v as Record<string, unknown>;
  return (
    typeof rec.semesterName === "string" &&
    Array.isArray(rec.periods) &&
    Array.isArray(rec.courses)
  );
}

function joinErrors(errors: Array<{ message: string }>): string {
  return errors.map((e) => e.message).join("；");
}

export default function ScheduleWizardPage() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const isDark = theme.background === "#000000";
  const gradientColors = isDark
    ? (["rgb(26,29,46)", "rgb(35,39,64)", "rgb(26,29,46)"] as const)
    : (["#47a5fd", "#cce5ff", "#f2f5f9"] as const);

  const [step, setStep] = useState<WizardStep>(1);
  const [semName, setSemName] = useState("");
  const [semStartDate, setSemStartDate] = useState("");
  const [semTotalWeeks, setSemTotalWeeks] = useState("");
  const [periods, setPeriods] = useState<PeriodSetting[]>(buildDefaultTemplate);
  const [addedCourses, setAddedCourses] = useState<DraftCourse[]>([]);
  const [form, setForm] = useState<CourseFormValue>(emptyCourseForm);
  const [finishing, setFinishing] = useState(false);

  // 草稿检查完成前禁止自动保存，避免把空状态覆盖进草稿
  const draftCheckedRef = useRef(false);

  // 进入页面：读取草稿并询问是否继续
  useEffect(() => {
    void (async () => {
      try {
        const raw = await AsyncStorage.getItem(DRAFT_KEY);
        if (raw) {
          const parsed: unknown = JSON.parse(raw);
          if (isWizardDraft(parsed)) {
            Alert.alert("继续上次草稿？", "检测到未完成的课表向导", [
              {
                text: "重新开始",
                style: "destructive",
                onPress: () => {
                  void AsyncStorage.removeItem(DRAFT_KEY).catch(
                    (err: unknown) => {
                      runtimeLogger.warn("ScheduleWizard", "清除草稿失败", err);
                    },
                  );
                  draftCheckedRef.current = true;
                },
              },
              {
                text: "继续",
                onPress: () => {
                  const d = parsed;
                  setStep(d.step === 2 || d.step === 3 ? d.step : 1);
                  setSemName(d.semesterName ?? "");
                  setSemStartDate(d.semesterStartDate ?? "");
                  setSemTotalWeeks(d.semesterTotalWeeks ?? "");
                  setPeriods(
                    d.periods.length > 0 ? d.periods : buildDefaultTemplate(),
                  );
                  setAddedCourses(
                    d.courses.map((c) => ({
                      ...c,
                      key: c.key || generateId("crs"),
                    })),
                  );
                  if (d.current) setForm(d.current);
                  draftCheckedRef.current = true;
                },
              },
            ]);
            return;
          }
        }
      } catch (err) {
        runtimeLogger.warn("ScheduleWizard", "读取草稿失败", err);
      }
      draftCheckedRef.current = true;
    })();
  }, []);

  // 草稿自动保存
  useEffect(() => {
    if (!draftCheckedRef.current) return;
    const draft: WizardDraft = {
      step,
      semesterName: semName,
      semesterStartDate: semStartDate,
      semesterTotalWeeks: semTotalWeeks,
      periods,
      courses: addedCourses,
      current: hasCourseFormContent(form) ? form : null,
    };
    void AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(draft)).catch(
      (err: unknown) => {
        runtimeLogger.warn("ScheduleWizard", "保存草稿失败", err);
      },
    );
  }, [step, semName, semStartDate, semTotalWeeks, periods, addedCourses, form]);

  const totalWeeksParsed = Number.parseInt(semTotalWeeks, 10) || 0;

  // ─── 步骤导航 ───

  const onNext = useCallback(() => {
    if (step === 1) {
      const errors = validateSemesterInput({
        name: semName,
        startDate: semStartDate,
        totalWeeks: Number.parseInt(semTotalWeeks, 10),
      });
      if (errors.length > 0) {
        showToast({ message: joinErrors(errors), type: "error" });
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      const errors = validatePeriods(periods);
      if (errors.length > 0) {
        showToast({ message: joinErrors(errors), type: "error" });
        return;
      }
      setStep(3);
    }
  }, [step, semName, semStartDate, semTotalWeeks, periods, showToast]);

  const onPrev = useCallback(() => {
    setStep((s) => (s === 3 ? 2 : 1));
  }, []);

  // ─── 课程添加（Step 3） ───

  const onAddCourse = useCallback(() => {
    const errors = validateCourseInput(
      {
        name: form.name,
        dayOfWeek: form.dayOfWeek,
        periods: [...form.periods].sort((a, b) => a - b),
        weeks: [...form.weeks].sort((a, b) => a - b),
      },
      { periods, totalWeeks: totalWeeksParsed },
    );
    if (errors.length > 0) {
      showToast({ message: joinErrors(errors), type: "error" });
      return;
    }
    setAddedCourses((prev) => [...prev, { ...form, key: generateId("crs") }]);
    setForm(emptyCourseForm());
  }, [form, periods, totalWeeksParsed, showToast]);

  const onRemoveDraftCourse = useCallback((key: string) => {
    setAddedCourses((prev) => prev.filter((c) => c.key !== key));
  }, []);

  // ─── 完成（Step 3） ───

  const onFinish = useCallback(async () => {
    // 当前表单填有内容时连带校验加入
    const finalCourses: CourseFormValue[] = addedCourses.map((c) => ({
      name: c.name,
      teacher: c.teacher,
      location: c.location,
      dayOfWeek: c.dayOfWeek,
      periods: c.periods,
      weeks: c.weeks,
      remark: c.remark,
    }));
    if (hasCourseFormContent(form)) {
      const errors = validateCourseInput(
        {
          name: form.name,
          dayOfWeek: form.dayOfWeek,
          periods: [...form.periods].sort((a, b) => a - b),
          weeks: [...form.weeks].sort((a, b) => a - b),
        },
        { periods, totalWeeks: totalWeeksParsed },
      );
      if (errors.length > 0) {
        showToast({ message: joinErrors(errors), type: "error" });
        return;
      }
      finalCourses.push({ ...form, remark: form.remark.trim() });
    }

    setFinishing(true);
    try {
      const semester = await scheduleStore.createSemester({
        name: semName,
        startDate: semStartDate,
        totalWeeks: Number.parseInt(semTotalWeeks, 10),
      });
      await scheduleStore.setPeriods(semester.id, periods);
      for (const c of finalCourses) {
        await scheduleStore.createCourse({ ...c, semesterId: semester.id });
      }
      await AsyncStorage.removeItem(DRAFT_KEY).catch((err: unknown) => {
        runtimeLogger.warn("ScheduleWizard", "清除草稿失败", err);
      });
      pendingSelection.semesterId = semester.id;
      runtimeLogger.info(
        "ScheduleWizard",
        `向导创建课表完成: ${semester.name}, ${String(finalCourses.length)} 门课程`,
      );
      showToast({ message: `课表「${semester.name}」已创建`, type: "success" });
      router.back();
    } catch (err) {
      runtimeLogger.error("ScheduleWizard", "创建课表失败", err);
      showToast({ message: errMsg(err, "创建失败"), type: "error" });
    } finally {
      setFinishing(false);
    }
  }, [
    addedCourses,
    form,
    periods,
    semName,
    semStartDate,
    semTotalWeeks,
    totalWeeksParsed,
    showToast,
  ]);

  // ═══════════════════════════════════════════════════════════════
  // 渲染
  // ═══════════════════════════════════════════════════════════════

  return (
    <View style={st.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <LinearGradient
        colors={gradientColors}
        locations={[0, 0.28, 1]}
        style={[st.gradient, { paddingTop: insets.top + 8 }]}
      >
        <PageHeader title="新建课表" />

        <ScrollView
          style={st.scrollView}
          contentContainerStyle={st.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[st.stepCard, { backgroundColor: theme.surface }]}>
            <Text style={[st.stepText, { color: theme.primary }]}>
              第 {step} 步 / 共 3 步 · {STEP_LABELS[step]}
            </Text>
          </View>

          {step === 1 ? (
            <View style={[st.formCard, { backgroundColor: theme.surface }]}>
              <ThemedText style={st.label}>学期名称 *</ThemedText>
              <TextInput
                style={[
                  st.input,
                  {
                    backgroundColor: theme.backgroundElement,
                    color: theme.text,
                  },
                ]}
                value={semName}
                placeholder="如 2025-2026-2"
                placeholderTextColor={theme.textSecondary}
                onChangeText={setSemName}
              />
              <ThemedText style={st.label}>起始日期（第 1 周周一）*</ThemedText>
              <TextInput
                style={[
                  st.input,
                  {
                    backgroundColor: theme.backgroundElement,
                    color: theme.text,
                  },
                ]}
                value={semStartDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={theme.textSecondary}
                onChangeText={setSemStartDate}
              />
              <ThemedText style={st.label}>总周数（1-60）*</ThemedText>
              <TextInput
                style={[
                  st.input,
                  {
                    backgroundColor: theme.backgroundElement,
                    color: theme.text,
                  },
                ]}
                value={semTotalWeeks}
                placeholder="20"
                placeholderTextColor={theme.textSecondary}
                keyboardType="number-pad"
                onChangeText={setSemTotalWeeks}
              />
            </View>
          ) : null}

          {step === 2 ? (
            <View style={[st.formCard, { backgroundColor: theme.surface }]}>
              <PeriodTableEditor value={periods} onChange={setPeriods} />
            </View>
          ) : null}

          {step === 3 ? (
            <>
              <View style={[st.formCard, { backgroundColor: theme.surface }]}>
                <CourseForm
                  value={form}
                  onChange={setForm}
                  periodList={periods}
                  totalWeeks={totalWeeksParsed}
                />
              </View>

              {addedCourses.length > 0 ? (
                <View style={[st.formCard, { backgroundColor: theme.surface }]}>
                  <ThemedText style={st.addedTitle}>
                    已添加（{addedCourses.length} 门）
                  </ThemedText>
                  {addedCourses.map((c) => (
                    <View key={c.key} style={st.addedRow}>
                      <View style={st.addedInfo}>
                        <ThemedText style={st.addedName}>{c.name}</ThemedText>
                        <ThemedText
                          style={st.addedMeta}
                          themeColor="textSecondary"
                        >
                          周{String(c.dayOfWeek)} · {c.periods.length} 节 ·{" "}
                          {c.weeks.length} 周
                        </ThemedText>
                      </View>
                      <TouchableOpacity
                        style={st.addedDel}
                        onPress={() => onRemoveDraftCourse(c.key)}
                      >
                        <MaterialIcon
                          name="close"
                          size={18}
                          color={theme.textSecondary}
                        />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              ) : null}
            </>
          ) : null}
        </ScrollView>

        {/* 底部导航 */}
        <View style={[st.footer, { backgroundColor: theme.background }]}>
          {step > 1 ? (
            <TouchableOpacity
              style={[
                st.navBtn,
                st.prevBtn,
                { backgroundColor: theme.surface },
              ]}
              onPress={onPrev}
              disabled={finishing}
            >
              <Text style={[st.navBtnText, { color: theme.text }]}>上一步</Text>
            </TouchableOpacity>
          ) : null}
          {step < 3 ? (
            <TouchableOpacity
              style={[st.navBtn, { backgroundColor: PRIMARY, flex: 1 }]}
              onPress={onNext}
              disabled={finishing}
            >
              <Text style={st.navBtnText}>下一步</Text>
            </TouchableOpacity>
          ) : (
            <>
              <TouchableOpacity
                style={[
                  st.navBtn,
                  st.prevBtn,
                  { backgroundColor: theme.surface, flex: 1 },
                ]}
                onPress={onAddCourse}
                disabled={finishing}
              >
                <MaterialIcon name="plus" size={16} color={PRIMARY} />
                <Text style={[st.navBtnText, { color: PRIMARY }]}>
                  添加课程
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  st.navBtn,
                  { backgroundColor: PRIMARY, flex: 1 },
                  finishing && { opacity: 0.6 },
                ]}
                onPress={() => {
                  void onFinish();
                }}
                disabled={finishing}
              >
                {finishing ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <MaterialIcon name="check" size={16} color="#fff" />
                )}
                <Text style={st.navBtnText}>完成</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </LinearGradient>
    </View>
  );
}

const st = StyleSheet.create({
  container: { flex: 1 },
  gradient: { flex: 1 },
  scrollView: { flex: 1 },
  content: { paddingHorizontal: 12, paddingBottom: 24 },

  stepCard: {
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginTop: 10,
  },
  stepText: { fontSize: 14, fontWeight: "700" },

  formCard: {
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
  },
  label: { fontSize: 14, fontWeight: "600", marginTop: 12, marginBottom: 8 },
  input: {
    height: 42,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 15,
  },

  addedTitle: { fontSize: 14, fontWeight: "700", marginBottom: 6 },
  addedRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(128,128,128,0.15)",
  },
  addedInfo: { flex: 1 },
  addedName: { fontSize: 15, fontWeight: "600" },
  addedMeta: { fontSize: 12, marginTop: 2 },
  addedDel: { padding: 8 },

  footer: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  navBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 10,
    paddingVertical: 13,
  },
  prevBtn: { paddingHorizontal: 18 },
  navBtnText: { color: "#fff", fontSize: 15, fontWeight: "600" },
});

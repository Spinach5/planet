/**
 * 课表管理页（Specs §7.2）。
 * 学期列表（设为当前/编辑/删除）+ 节次表编辑 + 课程管理（添加/编辑/删除），
 * 顶部工具栏：导入 JSON / 导出当前学期 / 新建学期。
 */
import DetailModal from "@/components/base/DetailModal";
import { MaterialIcon } from "@/components/base/MaterialIcon";
import { PageHeader } from "@/components/business/PageHeader";
import {
    buildDefaultTemplate,
    PeriodTableEditor,
} from "@/components/business/PeriodTableEditor";
import { ThemedText } from "@/components/themed/ThemedText";
import { useTheme } from "@/hooks/use-theme";
import { exportSemester } from "@/service/schedule/exporter";
import { pickAndImportScheduleFile } from "@/service/schedule/importer";
import { scheduleStore } from "@/service/schedule/store";
import type {
    LocalCourse,
    LocalSemester,
    PeriodSetting,
} from "@/service/schedule/types";
import { runtimeLogger } from "@/utils/runtimeLogger";
import { useToast } from "@/utils/toast";
import { LinearGradient } from "expo-linear-gradient";
import { router, Stack, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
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

/** 压缩周次表示："1-4,6,8-16" */
function summarizeWeeks(weeks: number[]): string {
  const sorted = [...weeks].sort((a, b) => a - b);
  if (sorted.length === 0) return "-";
  const parts: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (const w of sorted.slice(1)) {
    if (w === prev + 1) {
      prev = w;
      continue;
    }
    parts.push(
      start === prev ? String(start) : `${String(start)}-${String(prev)}`,
    );
    start = w;
    prev = w;
  }
  parts.push(
    start === prev ? String(start) : `${String(start)}-${String(prev)}`,
  );
  return parts.join(",");
}

function courseSummary(course: LocalCourse): string {
  const periodText = [...course.periods].sort((a, b) => a - b).join(",");
  return `周${String(course.dayOfWeek)} 第${periodText}节 · ${summarizeWeeks(course.weeks)}周`;
}

interface SemesterFormState {
  mode: "create" | "edit";
  id: string | null;
  name: string;
  startDate: string;
  totalWeeks: string;
}

function errMsg(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export default function ScheduleManagePage() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const isDark = theme.background === "#000000";
  const gradientColors = isDark
    ? (["rgb(26,29,46)", "rgb(35,39,64)", "rgb(26,29,46)"] as const)
    : (["#47a5fd", "#cce5ff", "#f2f5f9"] as const);

  const [semesters, setSemesters] = useState<LocalSemester[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [periods, setPeriods] = useState<PeriodSetting[]>([]);
  const [courses, setCourses] = useState<LocalCourse[]>([]);
  const [busy, setBusy] = useState(false);
  const [semForm, setSemForm] = useState<SemesterFormState | null>(null);
  const [periodDraft, setPeriodDraft] = useState<PeriodSetting[] | null>(null);

  const selectedIdRef = useRef<string | null>(null);

  /** 重载仓库；selectId 指定选中项，缺省保持当前选择 */
  const reload = useCallback(async (selectId?: string | null) => {
    const sems = await scheduleStore.listSemesters();
    setSemesters(sems);
    let target = selectId ?? selectedIdRef.current;
    if (!target || !sems.some((s) => s.id === target)) {
      target = sems[0]?.id ?? null;
    }
    selectedIdRef.current = target;
    setSelectedId(target);
    if (target) {
      const [p, c] = await Promise.all([
        scheduleStore.getPeriods(target),
        scheduleStore.listCourses(target),
      ]);
      setPeriods(p);
      setCourses(c);
    } else {
      setPeriods([]);
      setCourses([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void reload().catch((err: unknown) => {
        runtimeLogger.error("ScheduleManage", "读取本地课表失败", err);
      });
    }, [reload]),
  );

  const selectedSemester = semesters.find((s) => s.id === selectedId) ?? null;
  const sortedCourses = [...courses].sort(
    (a, b) =>
      a.dayOfWeek - b.dayOfWeek ||
      Math.min(...a.periods) - Math.min(...b.periods),
  );

  // ─── 导入 / 导出 ───

  const onImportJson = useCallback(async () => {
    setBusy(true);
    try {
      const result = await pickAndImportScheduleFile();
      if (!result) return;
      showToast({
        message: result.merged
          ? `已合并到学期「${result.semesterName}」`
          : `已导入学期「${result.semesterName}」`,
        type: "success",
      });
      await reload(result.semesterId);
    } catch (err) {
      runtimeLogger.error("ScheduleManage", "导入 JSON 失败", err);
      showToast({ message: errMsg(err, "导入失败"), type: "error" });
    } finally {
      setBusy(false);
    }
  }, [reload, showToast]);

  const onExportSemester = useCallback(async () => {
    if (!selectedId) {
      showToast({ message: "请先选择一个学期", type: "warning" });
      return;
    }
    setBusy(true);
    try {
      const res = await exportSemester(selectedId);
      showToast({
        message: res.copied
          ? "课表 JSON 已复制到剪贴板"
          : `已导出 ${res.fileName}`,
        type: "success",
      });
    } catch (err) {
      runtimeLogger.error("ScheduleManage", "导出学期失败", err);
      showToast({ message: errMsg(err, "导出失败"), type: "error" });
    } finally {
      setBusy(false);
    }
  }, [selectedId, showToast]);

  // ─── 学期 CRUD ───

  const onOpenCreateSemester = useCallback(() => {
    setSemForm({
      mode: "create",
      id: null,
      name: "",
      startDate: "",
      totalWeeks: "",
    });
  }, []);

  const onOpenEditSemester = useCallback((s: LocalSemester) => {
    setSemForm({
      mode: "edit",
      id: s.id,
      name: s.name,
      startDate: s.startDate,
      totalWeeks: String(s.totalWeeks),
    });
  }, []);

  const onSaveSemester = useCallback(async () => {
    if (!semForm) return;
    const totalWeeks = Number.parseInt(semForm.totalWeeks, 10);
    try {
      if (semForm.mode === "create") {
        const created = await scheduleStore.createSemester({
          name: semForm.name,
          startDate: semForm.startDate,
          totalWeeks,
        });
        showToast({ message: "学期已创建", type: "success" });
        await reload(created.id);
      } else if (semForm.id) {
        await scheduleStore.updateSemester(semForm.id, {
          name: semForm.name,
          startDate: semForm.startDate,
          totalWeeks,
        });
        showToast({ message: "学期已更新", type: "success" });
        await reload();
      }
      setSemForm(null);
    } catch (err) {
      runtimeLogger.warn("ScheduleManage", "保存学期失败", err);
      showToast({ message: errMsg(err, "保存失败"), type: "error" });
    }
  }, [semForm, reload, showToast]);

  const confirmRemoveSemester = useCallback(
    (s: LocalSemester) => {
      Alert.alert(
        "删除学期",
        `将同时删除「${s.name}」的节次表与全部课程，且不可恢复`,
        [
          { text: "取消", style: "cancel" },
          {
            text: "删除",
            style: "destructive",
            onPress: () => {
              void (async () => {
                try {
                  await scheduleStore.removeSemester(s.id);
                  showToast({ message: "学期已删除", type: "success" });
                  await reload();
                } catch (err) {
                  runtimeLogger.error("ScheduleManage", "删除学期失败", err);
                  showToast({
                    message: errMsg(err, "删除失败"),
                    type: "error",
                  });
                }
              })();
            },
          },
        ],
      );
    },
    [reload, showToast],
  );

  // ─── 节次表 ───

  const onOpenPeriods = useCallback(() => {
    setPeriodDraft(periods.length > 0 ? [...periods] : buildDefaultTemplate());
  }, [periods]);

  const onSavePeriods = useCallback(async () => {
    if (!periodDraft || !selectedId) return;
    try {
      await scheduleStore.setPeriods(selectedId, periodDraft);
      showToast({ message: "节次表已保存", type: "success" });
      setPeriodDraft(null);
      await reload();
    } catch (err) {
      runtimeLogger.warn("ScheduleManage", "保存节次表失败", err);
      showToast({ message: errMsg(err, "保存失败"), type: "error" });
    }
  }, [periodDraft, selectedId, reload, showToast]);

  // ─── 课程 ───

  const onAddCourse = useCallback(() => {
    if (!selectedId) return;
    router.push({
      pathname: "/course/course-edit",
      params: { semesterId: selectedId },
    });
  }, [selectedId]);

  const onEditCourse = useCallback((c: LocalCourse) => {
    router.push({
      pathname: "/course/course-edit",
      params: { semesterId: c.semesterId, courseId: c.id },
    });
  }, []);

  const confirmRemoveCourse = useCallback(
    (c: LocalCourse) => {
      Alert.alert("删除课程", `确定删除「${c.name}」吗？`, [
        { text: "取消", style: "cancel" },
        {
          text: "删除",
          style: "destructive",
          onPress: () => {
            void (async () => {
              try {
                await scheduleStore.removeCourse(c.id);
                showToast({ message: "课程已删除", type: "success" });
                await reload();
              } catch (err) {
                runtimeLogger.error("ScheduleManage", "删除课程失败", err);
                showToast({ message: errMsg(err, "删除失败"), type: "error" });
              }
            })();
          },
        },
      ]);
    },
    [reload, showToast],
  );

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
        <PageHeader title="管理课表" />

        <ScrollView
          style={st.scrollView}
          contentContainerStyle={st.content}
          keyboardShouldPersistTaps="handled"
        >
          {/* 顶部工具栏 */}
          <View style={st.toolbar}>
            <TouchableOpacity
              style={[st.toolBtn, { backgroundColor: theme.surface }]}
              onPress={() => {
                void onImportJson();
              }}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator size="small" color={PRIMARY} />
              ) : (
                <MaterialIcon
                  name="file-upload-outline"
                  size={16}
                  color={PRIMARY}
                />
              )}
              <Text style={[st.toolBtnText, { color: PRIMARY }]}>
                导入 JSON
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[st.toolBtn, { backgroundColor: theme.surface }]}
              onPress={() => {
                void onExportSemester();
              }}
              disabled={busy}
            >
              <MaterialIcon name="export" size={16} color={PRIMARY} />
              <Text style={[st.toolBtnText, { color: PRIMARY }]}>导出学期</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[st.toolBtn, { backgroundColor: PRIMARY }]}
              onPress={onOpenCreateSemester}
              disabled={busy}
            >
              <MaterialIcon name="plus" size={16} color="#fff" />
              <Text style={[st.toolBtnText, { color: "#fff" }]}>新建学期</Text>
            </TouchableOpacity>
          </View>

          {/* 学期列表 */}
          {semesters.length === 0 ? (
            <View style={st.emptyBox}>
              <ThemedText themeColor="textSecondary">
                还没有学期，点上方「新建学期」或「导入 JSON」开始
              </ThemedText>
            </View>
          ) : (
            semesters.map((s) => {
              const isCurrent = s.id === selectedId;
              return (
                <TouchableOpacity
                  key={s.id}
                  style={[
                    st.semCard,
                    { backgroundColor: theme.surface },
                    isCurrent && { borderColor: PRIMARY, borderWidth: 1.5 },
                  ]}
                  onPress={() => {
                    void reload(s.id);
                  }}
                  activeOpacity={0.8}
                >
                  <View style={st.semInfo}>
                    <View style={st.semTitleRow}>
                      <ThemedText style={st.semName}>{s.name}</ThemedText>
                      {isCurrent ? (
                        <View style={st.currentBadge}>
                          <Text style={st.currentBadgeText}>当前</Text>
                        </View>
                      ) : null}
                    </View>
                    <ThemedText style={st.semMeta} themeColor="textSecondary">
                      {s.startDate} · 共 {s.totalWeeks} 周
                    </ThemedText>
                  </View>
                  <TouchableOpacity
                    style={st.iconBtn}
                    onPress={() => onOpenEditSemester(s)}
                  >
                    <MaterialIcon name="pencil" size={18} color={PRIMARY} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={st.iconBtn}
                    onPress={() => confirmRemoveSemester(s)}
                  >
                    <MaterialIcon
                      name="trash-can-outline"
                      size={18}
                      color={theme.error}
                    />
                  </TouchableOpacity>
                </TouchableOpacity>
              );
            })
          )}

          {/* 选中学期详情 */}
          {selectedSemester ? (
            <>
              <View style={st.sectionHeader}>
                <ThemedText style={st.sectionTitle}>
                  节次表（{periods.length} 节）
                </ThemedText>
                <TouchableOpacity style={st.linkBtn} onPress={onOpenPeriods}>
                  <MaterialIcon name="pencil" size={14} color={PRIMARY} />
                  <Text style={st.linkBtnText}>编辑节次表</Text>
                </TouchableOpacity>
              </View>
              <View style={[st.card, { backgroundColor: theme.surface }]}>
                {periods.length === 0 ? (
                  <ThemedText style={st.emptyText} themeColor="textSecondary">
                    还没有节次表，点右上「编辑节次表」设置
                  </ThemedText>
                ) : (
                  periods.map((p) => (
                    <View key={p.index} style={st.periodRow}>
                      <ThemedText style={st.periodIndex}>
                        第{p.index}节
                      </ThemedText>
                      <ThemedText
                        style={st.periodTime}
                        themeColor="textSecondary"
                      >
                        {p.startTime} - {p.endTime}
                      </ThemedText>
                    </View>
                  ))
                )}
              </View>

              <View style={st.sectionHeader}>
                <ThemedText style={st.sectionTitle}>
                  课程（{courses.length} 门）
                </ThemedText>
                <TouchableOpacity style={st.linkBtn} onPress={onAddCourse}>
                  <MaterialIcon name="plus" size={14} color={PRIMARY} />
                  <Text style={st.linkBtnText}>添加课程</Text>
                </TouchableOpacity>
              </View>
              <View style={[st.card, { backgroundColor: theme.surface }]}>
                {sortedCourses.length === 0 ? (
                  <ThemedText style={st.emptyText} themeColor="textSecondary">
                    暂无课程，点右上「添加课程」创建
                  </ThemedText>
                ) : (
                  sortedCourses.map((c) => (
                    <View key={c.id} style={st.courseRow}>
                      <View style={st.courseInfo}>
                        <ThemedText style={st.courseName}>{c.name}</ThemedText>
                        <ThemedText
                          style={st.courseMeta}
                          themeColor="textSecondary"
                        >
                          {courseSummary(c)}
                        </ThemedText>
                      </View>
                      <TouchableOpacity
                        style={st.iconBtn}
                        onPress={() => onEditCourse(c)}
                      >
                        <MaterialIcon name="pencil" size={18} color={PRIMARY} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={st.iconBtn}
                        onPress={() => confirmRemoveCourse(c)}
                      >
                        <MaterialIcon
                          name="trash-can-outline"
                          size={18}
                          color={theme.error}
                        />
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </View>
            </>
          ) : null}
        </ScrollView>

        {/* 学期表单弹窗 */}
        <DetailModal
          visible={semForm !== null}
          title={semForm?.mode === "edit" ? "编辑学期" : "新建学期"}
          onClose={() => setSemForm(null)}
        >
          {semForm ? (
            <View style={st.formBody}>
              <Text style={[st.formLabel, { color: theme.textSecondary }]}>
                学期名称
              </Text>
              <TextInput
                style={[
                  st.formInput,
                  {
                    backgroundColor: theme.backgroundElement,
                    color: theme.text,
                  },
                ]}
                value={semForm.name}
                placeholder="如 2025-2026-2"
                placeholderTextColor={theme.textSecondary}
                onChangeText={(t) => setSemForm({ ...semForm, name: t })}
              />
              <Text style={[st.formLabel, { color: theme.textSecondary }]}>
                起始日期（第 1 周周一）
              </Text>
              <TextInput
                style={[
                  st.formInput,
                  {
                    backgroundColor: theme.backgroundElement,
                    color: theme.text,
                  },
                ]}
                value={semForm.startDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={theme.textSecondary}
                onChangeText={(t) => setSemForm({ ...semForm, startDate: t })}
              />
              <Text style={[st.formLabel, { color: theme.textSecondary }]}>
                总周数（1-60）
              </Text>
              <TextInput
                style={[
                  st.formInput,
                  {
                    backgroundColor: theme.backgroundElement,
                    color: theme.text,
                  },
                ]}
                value={semForm.totalWeeks}
                placeholder="20"
                placeholderTextColor={theme.textSecondary}
                keyboardType="number-pad"
                onChangeText={(t) => setSemForm({ ...semForm, totalWeeks: t })}
              />
              <TouchableOpacity
                style={st.primaryBtn}
                onPress={() => {
                  void onSaveSemester();
                }}
              >
                <Text style={st.primaryBtnText}>保存</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </DetailModal>

        {/* 节次表编辑弹窗 */}
        <DetailModal
          visible={periodDraft !== null}
          title="编辑节次表"
          onClose={() => setPeriodDraft(null)}
        >
          {periodDraft ? (
            <View style={st.formBody}>
              <PeriodTableEditor
                value={periodDraft}
                onChange={setPeriodDraft}
              />
              <TouchableOpacity
                style={st.primaryBtn}
                onPress={() => {
                  void onSavePeriods();
                }}
              >
                <Text style={st.primaryBtnText}>保存</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </DetailModal>
      </LinearGradient>
    </View>
  );
}

const st = StyleSheet.create({
  container: { flex: 1 },
  gradient: { flex: 1 },
  scrollView: { flex: 1 },
  content: { paddingHorizontal: 12, paddingBottom: 40 },

  // Toolbar
  toolbar: { flexDirection: "row", gap: 8, marginVertical: 10 },
  toolBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 34,
    borderRadius: 8,
    paddingHorizontal: 12,
  },
  toolBtnText: { fontSize: 13, fontWeight: "600" },

  // Semester list
  semCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  semInfo: { flex: 1 },
  semTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  semName: { fontSize: 16, fontWeight: "700" },
  semMeta: { fontSize: 12, marginTop: 2 },
  currentBadge: {
    backgroundColor: PRIMARY,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  currentBadgeText: { color: "#fff", fontSize: 10, fontWeight: "700" },
  iconBtn: { padding: 8 },

  // Sections
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 16,
    marginBottom: 8,
  },
  sectionTitle: { fontSize: 15, fontWeight: "700" },
  linkBtn: { flexDirection: "row", alignItems: "center", gap: 4, padding: 4 },
  linkBtnText: { fontSize: 13, fontWeight: "600", color: PRIMARY },

  card: { borderRadius: 12, padding: 12 },
  emptyText: { fontSize: 13, textAlign: "center", paddingVertical: 12 },
  periodRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
  },
  periodIndex: { fontSize: 14, width: 56 },
  periodTime: { fontSize: 14 },
  courseRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
  },
  courseInfo: { flex: 1 },
  courseName: { fontSize: 15, fontWeight: "600" },
  courseMeta: { fontSize: 12, marginTop: 2 },
  emptyBox: { alignItems: "center", paddingVertical: 48 },

  // Forms inside DetailModal
  formBody: { paddingHorizontal: 16, paddingBottom: 8 },
  formLabel: { fontSize: 13, marginTop: 10, marginBottom: 6 },
  formInput: {
    height: 40,
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 14,
  },
  primaryBtn: {
    marginTop: 16,
    backgroundColor: PRIMARY,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  primaryBtnText: { color: "#fff", fontSize: 15, fontWeight: "600" },
});

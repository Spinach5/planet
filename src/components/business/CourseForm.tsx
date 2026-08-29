import { ThemedText } from "@/components/themed/ThemedText";
import { useTheme } from "@/hooks/use-theme";
import type { PeriodSetting } from "@/service/schedule/types";
import { StyleSheet, TextInput, TouchableOpacity, View } from "react-native";

const WEEK_NAMES = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

/** 课程表单值（本地课程的可编辑字段，course-edit 与向导共用） */
export interface CourseFormValue {
  name: string;
  teacher: string;
  location: string;
  dayOfWeek: number;
  periods: number[];
  weeks: number[];
  remark: string;
}

/** 表单是否填有内容（向导判断「完成」时是否连带当前表单） */
export function hasCourseFormContent(form: CourseFormValue): boolean {
  return Boolean(
    form.name.trim() ||
    form.teacher.trim() ||
    form.location.trim() ||
    form.remark.trim() ||
    form.periods.length > 0 ||
    form.weeks.length > 0,
  );
}

export function emptyCourseForm(): CourseFormValue {
  return {
    name: "",
    teacher: "",
    location: "",
    dayOfWeek: 1,
    periods: [],
    weeks: [],
    remark: "",
  };
}

interface CourseFormProps {
  value: CourseFormValue;
  onChange: (next: CourseFormValue) => void;
  /** 学期节次表（节次多选的取值范围） */
  periodList: PeriodSetting[];
  /** 学期总周数（周次多选的取值范围） */
  totalWeeks: number;
}

function toggleIn(list: number[], v: number): number[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

/**
 * 课程编辑表单（Specs §7.3）：名称/教师/地点/星期/节次(多选)/周次(多选含快捷)/备注。
 * 受控组件，不含保存逻辑；校验由调用方用 validateCourseInput 完成。
 */
export function CourseForm({
  value,
  onChange,
  periodList,
  totalWeeks,
}: CourseFormProps) {
  const theme = useTheme();

  const patch = (p: Partial<CourseFormValue>) => onChange({ ...value, ...p });

  const weekNumbers = Array.from({ length: totalWeeks }, (_, i) => i + 1);
  const oddWeeks = weekNumbers.filter((w) => w % 2 === 1);
  const evenWeeks = weekNumbers.filter((w) => w % 2 === 0);

  return (
    <View>
      <ThemedText style={cf.label}>课程名称 *</ThemedText>
      <TextInput
        style={[
          cf.input,
          { backgroundColor: theme.surface, color: theme.text },
        ]}
        value={value.name}
        placeholder="如 高等数学"
        placeholderTextColor={theme.textSecondary}
        onChangeText={(t) => patch({ name: t })}
      />

      <ThemedText style={cf.label}>教师</ThemedText>
      <TextInput
        style={[
          cf.input,
          { backgroundColor: theme.surface, color: theme.text },
        ]}
        value={value.teacher}
        placeholder="选填"
        placeholderTextColor={theme.textSecondary}
        onChangeText={(t) => patch({ teacher: t })}
      />

      <ThemedText style={cf.label}>地点</ThemedText>
      <TextInput
        style={[
          cf.input,
          { backgroundColor: theme.surface, color: theme.text },
        ]}
        value={value.location}
        placeholder="如 教1-101"
        placeholderTextColor={theme.textSecondary}
        onChangeText={(t) => patch({ location: t })}
      />

      <ThemedText style={cf.label}>星期 *</ThemedText>
      <View style={cf.chipWrap}>
        {WEEK_NAMES.map((label, i) => {
          const day = i + 1;
          const selected = value.dayOfWeek === day;
          return (
            <TouchableOpacity
              key={label}
              style={[
                cf.chip,
                { backgroundColor: selected ? theme.primary : theme.surface },
              ]}
              onPress={() => patch({ dayOfWeek: day })}
            >
              <ThemedText style={[cf.chipText, selected && { color: "#fff" }]}>
                {label}
              </ThemedText>
            </TouchableOpacity>
          );
        })}
      </View>

      <ThemedText style={cf.label}>节次 *</ThemedText>
      {periodList.length === 0 ? (
        <ThemedText style={cf.hint} themeColor="textSecondary">
          该学期还没有节次表，请先在「管理课表」中设置
        </ThemedText>
      ) : (
        <View style={cf.chipWrap}>
          {[...periodList]
            .sort((a, b) => a.index - b.index)
            .map((p) => {
              const selected = value.periods.includes(p.index);
              return (
                <TouchableOpacity
                  key={p.index}
                  style={[
                    cf.chip,
                    {
                      backgroundColor: selected ? theme.primary : theme.surface,
                    },
                  ]}
                  onPress={() =>
                    patch({ periods: toggleIn(value.periods, p.index) })
                  }
                >
                  <ThemedText
                    style={[cf.chipText, selected && { color: "#fff" }]}
                  >
                    {p.index}
                  </ThemedText>
                </TouchableOpacity>
              );
            })}
        </View>
      )}

      <ThemedText style={cf.label}>上课周次 *</ThemedText>
      <View style={cf.quickRow}>
        <TouchableOpacity
          style={[cf.quickBtn, { backgroundColor: theme.surface }]}
          onPress={() => patch({ weeks: weekNumbers })}
        >
          <ThemedText style={cf.quickText}>全部</ThemedText>
        </TouchableOpacity>
        <TouchableOpacity
          style={[cf.quickBtn, { backgroundColor: theme.surface }]}
          onPress={() => patch({ weeks: oddWeeks })}
        >
          <ThemedText style={cf.quickText}>单周</ThemedText>
        </TouchableOpacity>
        <TouchableOpacity
          style={[cf.quickBtn, { backgroundColor: theme.surface }]}
          onPress={() => patch({ weeks: evenWeeks })}
        >
          <ThemedText style={cf.quickText}>双周</ThemedText>
        </TouchableOpacity>
        <TouchableOpacity
          style={[cf.quickBtn, { backgroundColor: theme.surface }]}
          onPress={() => patch({ weeks: [] })}
        >
          <ThemedText style={cf.quickText}>清空</ThemedText>
        </TouchableOpacity>
      </View>
      <View style={cf.weekWrap}>
        {weekNumbers.map((w) => {
          const selected = value.weeks.includes(w);
          return (
            <TouchableOpacity
              key={w}
              style={[
                cf.weekChip,
                { backgroundColor: selected ? theme.primary : theme.surface },
              ]}
              onPress={() => patch({ weeks: toggleIn(value.weeks, w) })}
            >
              <ThemedText style={[cf.weekText, selected && { color: "#fff" }]}>
                {w}
              </ThemedText>
            </TouchableOpacity>
          );
        })}
      </View>

      <ThemedText style={cf.label}>备注</ThemedText>
      <TextInput
        style={[
          cf.input,
          cf.remarkInput,
          { backgroundColor: theme.surface, color: theme.text },
        ]}
        value={value.remark}
        placeholder="选填"
        placeholderTextColor={theme.textSecondary}
        multiline
        onChangeText={(t) => patch({ remark: t })}
      />
    </View>
  );
}

const cf = StyleSheet.create({
  label: { fontSize: 14, fontWeight: "600", marginTop: 14, marginBottom: 8 },
  input: {
    height: 42,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  remarkInput: { height: 72, paddingTop: 10, textAlignVertical: "top" },
  hint: { fontSize: 13 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 14,
    height: 34,
    borderRadius: 17,
    justifyContent: "center",
    alignItems: "center",
    minWidth: 52,
  },
  chipText: { fontSize: 14, fontWeight: "600" },
  quickRow: { flexDirection: "row", gap: 8, marginBottom: 8 },
  quickBtn: {
    paddingHorizontal: 12,
    height: 30,
    borderRadius: 15,
    justifyContent: "center",
  },
  quickText: { fontSize: 13, fontWeight: "600" },
  weekWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  weekChip: {
    width: 40,
    height: 34,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  weekText: { fontSize: 14, fontWeight: "600" },
});

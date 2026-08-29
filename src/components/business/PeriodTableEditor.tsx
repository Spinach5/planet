import { MaterialIcon } from "@/components/base/MaterialIcon";
import { ThemedText } from "@/components/themed/ThemedText";
import { useTheme } from "@/hooks/use-theme";
import type { PeriodSetting } from "@/service/schedule/types";
import { StyleSheet, TextInput, TouchableOpacity, View } from "react-native";

const MAX_PERIODS = 30;

function minutesToHHmm(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** 默认节次模板：12 节、每节 45 分钟、课间 10 分钟，从 08:00 开始（Specs §7.5） */
export function buildDefaultTemplate(): PeriodSetting[] {
  const rows: PeriodSetting[] = [];
  let minutes = 8 * 60;
  for (let i = 1; i <= 12; i++) {
    const end = minutes + 45;
    rows.push({
      index: i,
      startTime: minutesToHHmm(minutes),
      endTime: minutesToHHmm(end),
    });
    minutes = end + 10;
  }
  return rows;
}

/** "8:05" → "08:05"；无法识别时原样返回（保存时统一校验时间格式） */
function normalizeTime(value: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return value.trim();
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}

interface PeriodTableEditorProps {
  value: PeriodSetting[];
  onChange: (next: PeriodSetting[]) => void;
}

/**
 * 节次表编辑器 §7.5）。[]
 * 受控组件：行数 = 节数，ind1..N；时间格式在保存时[] validatePeriods 校验。
 */
export function PeriodTableEditor({ value, onChange }: PeriodTableEditorProps) {
  const theme = useTheme();
  const rows = [...value].sort((a, b) => a.index - b.index);
  const template = buildDefaultTemplate();

  const updateRow = (index: number, patch: Partial<PeriodSetting>) => {
    onChange(
      rows.map((row) => (row.index === index ? { ...row, ...patch } : row)),
    );
  };

  const changeCount = (nextCount: number) => {
    const clamped = Math.max(1, Math.min(MAX_PERIODS, nextCount));
    if (clamped === rows.length) return;
    if (clamped < rows.length) {
      onChange(rows.slice(0, clamped));
      return;
    }
    // 扩展：新增节沿用默认模板时间，减少逐行录入
    const next = [...rows];
    for (let i = rows.length + 1; i <= clamped; i++) {
      // 模板只有 12 节，超出部分索引越界为 undefined
      const fallback = template.at(i - 1);
      next.push({
        index: i,
        startTime: fallback?.startTime ?? "",
        endTime: fallback?.endTime ?? "",
      });
    }
    onChange(next);
  };

  return (
    <View>
      <View style={pe.countRow}>
        <ThemedText style={pe.countLabel}>每天节数</ThemedText>
        <TouchableOpacity
          style={[pe.countBtn, { backgroundColor: theme.backgroundElement }]}
          onPress={() => changeCount(rows.length - 1)}
        >
          <MaterialIcon name="minus" size={18} color={theme.text} />
        </TouchableOpacity>
        <ThemedText style={pe.countNum}>{String(rows.length)}</ThemedText>
        <TouchableOpacity
          style={[pe.countBtn, { backgroundColor: theme.backgroundElement }]}
          onPress={() => changeCount(rows.length + 1)}
        >
          <MaterialIcon name="plus" size={18} color={theme.text} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[pe.templateBtn, { borderColor: theme.primary }]}
          onPress={() => onChange(template)}
        >
          <MaterialIcon name="magic-staff" size={14} color={theme.primary} />
          <ThemedText style={[pe.templateBtnText, { color: theme.primary }]}>
            默认节次
          </ThemedText>
        </TouchableOpacity>
      </View>

      {rows.map((row) => (
        <View
          key={row.index}
          style={[pe.row, { borderBottomColor: theme.backgroundElement }]}
        >
          <ThemedText style={pe.rowIndex}>第{String(row.index)}节</ThemedText>
          <TextInput
            style={[
              pe.timeInput,
              { backgroundColor: theme.backgroundElement, color: theme.text },
            ]}
            value={row.startTime}
            placeholder="HH:mm"
            placeholderTextColor={theme.textSecondary}
            onChangeText={(text) => updateRow(row.index, { startTime: text })}
            onBlur={() =>
              updateRow(row.index, { startTime: normalizeTime(row.startTime) })
            }
          />
          <ThemedText themeColor="textSecondary">-</ThemedText>
          <TextInput
            style={[
              pe.timeInput,
              { backgroundColor: theme.backgroundElement, color: theme.text },
            ]}
            value={row.endTime}
            placeholder="HH:mm"
            placeholderTextColor={theme.textSecondary}
            onChangeText={(text) => updateRow(row.index, { endTime: text })}
            onBlur={() =>
              updateRow(row.index, { endTime: normalizeTime(row.endTime) })
            }
          />
        </View>
      ))}
    </View>
  );
}

const pe = StyleSheet.create({
  countRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  countLabel: { fontSize: 15, fontWeight: "600", marginRight: "auto" },
  countBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  countNum: {
    fontSize: 16,
    fontWeight: "700",
    minWidth: 24,
    textAlign: "center",
  },
  templateBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 30,
  },
  templateBtnText: { fontSize: 12, fontWeight: "600" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowIndex: { fontSize: 14, width: 48 },
  timeInput: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 14,
    textAlign: "center",
  },
});

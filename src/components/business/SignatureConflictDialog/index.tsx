import { MaterialIcon } from "@/components/base/MaterialIcon";
import { useTheme } from "@/hooks/use-theme";
import { Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";

interface SignatureConflictDialogProps {
  visible: boolean;
  /** 是否检测到当前安装的是 debug 签名版本（展示更友好的文案） */
  isDebugBuild: boolean;
  /** 冲突详情，用于日志与展示 */
  message: string;
  onClose: () => void;
}

export function SignatureConflictDialog({
  visible,
  isDebugBuild,
  message,
  onClose,
}: SignatureConflictDialogProps) {
  const theme = useTheme();

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={s.overlay}>
        <View style={[s.box, { backgroundColor: theme.surface }]}>
          <View style={s.iconWrap}>
            <MaterialIcon name="alert-circle" size={40} color="#ff9800" />
          </View>
          <Text style={[s.title, { color: theme.text }]}>签名不匹配</Text>

          {isDebugBuild ? (
            <Text style={[s.body, { color: theme.textSecondary }]}>
              你当前安装的是开发测试版，与正式版签名不同，无法覆盖安装。
              请先卸载当前版本，再下载正式版重新安装。
            </Text>
          ) : (
            <Text style={[s.body, { color: theme.textSecondary }]}>
              {message || "当前应用的签名与更新包不一致，无法直接安装。"}
            </Text>
          )}

          <View style={s.section}>
            <Text style={[s.sectionTitle, { color: theme.text }]}>
              可能原因
            </Text>
            <Text style={[s.sectionItem, { color: theme.textSecondary }]}>
              · 安装的是开发测试版，签名不同
            </Text>
            <Text style={[s.sectionItem, { color: theme.textSecondary }]}>
              · 应用签名密钥已更换
            </Text>
          </View>

          <View style={s.section}>
            <Text style={[s.sectionTitle, { color: theme.text }]}>
              建议操作
            </Text>
            <Text style={[s.sectionItem, { color: theme.textSecondary }]}>
              1. 备份重要数据
            </Text>
            <Text style={[s.sectionItem, { color: theme.textSecondary }]}>
              2. 卸载当前应用
            </Text>
            <Text style={[s.sectionItem, { color: theme.textSecondary }]}>
              3. 重新安装新版本
            </Text>
          </View>

          <TouchableOpacity style={[s.btnPrimary]} onPress={onClose}>
            <Text style={s.btnPrimaryText}>我知道了</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: 40,
  },
  box: {
    borderRadius: 16,
    padding: 24,
  },
  iconWrap: {
    alignItems: "center",
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 12,
    textAlign: "center",
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
    textAlign: "center",
  },
  section: {
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 4,
  },
  sectionItem: {
    fontSize: 13,
    lineHeight: 20,
  },
  btnPrimary: {
    backgroundColor: "#47a5fd",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 8,
  },
  btnPrimaryText: {
    fontSize: 16,
    color: "#fff",
    fontWeight: "600",
  },
});

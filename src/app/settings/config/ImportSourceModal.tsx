/**
 * 配置源导入弹窗（P5）。
 * 支持两种方式：URL 导入（下载校验）与本地文件导入（expo-document-picker）。
 * 非官方源导入前弹出安全确认。
 */
import { MaterialIcon } from "@/components/base/MaterialIcon";
import { useTheme } from "@/hooks/use-theme";
import { ConfigSourceService } from "@/service/api/ConfigSourceService";
import { useToast } from "@/utils/toast";
import * as DocumentPicker from "expo-document-picker";
import { useCallback, useState } from "react";
import {
  Alert,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

interface ImportSourceModalProps {
  visible: boolean;
  onClose: () => void;
  onImported: () => void;
}

export function ImportSourceModal({
  visible,
  onClose,
  onImported,
}: ImportSourceModalProps) {
  const theme = useTheme();
  const { showToast } = useToast();
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const reset = useCallback(() => {
    setUrl("");
    setName("");
    setBusy(false);
  }, []);

  const handleClose = useCallback(() => {
    if (busy) return;
    reset();
    onClose();
  }, [busy, reset, onClose]);

  const confirmCustomSource = useCallback(
    async (): Promise<boolean> =>
      new Promise<boolean>((resolve) => {
        Alert.alert(
          "安全提示",
          "您正在导入一个非官方配置源。配置源决定了教务请求的规则，来源不可信可能导致信息泄露或请求异常。\n\n仅导入您信任的来源。",
          [
            { text: "取消", onPress: () => resolve(false), style: "cancel" },
            { text: "我信任此来源", onPress: () => resolve(true) },
          ],
        );
      }),
    [],
  );

  const handleImportByUrl = useCallback(async () => {
    const trimmed = url.trim();
    if (!trimmed) {
      showToast({ message: "请输入配置 URL", type: "warning" });
      return;
    }
    if (!ConfigSourceService.isAllowedUrl(trimmed)) {
      showToast({
        message: "仅支持 HTTPS 配置源地址（不允许本地地址）",
        type: "error",
      });
      return;
    }
    const ok = await confirmCustomSource();
    if (!ok) return;

    setBusy(true);
    try {
      await ConfigSourceService.addSourceByUrl(trimmed, name.trim() || undefined);
      showToast({ message: "配置源导入成功", type: "success" });
      reset();
      onImported();
    } catch (error) {
      showToast({
        message: error instanceof Error ? error.message : "导入失败",
        type: "error",
      });
    } finally {
      setBusy(false);
    }
  }, [url, name, confirmCustomSource, reset, onImported, showToast]);

  const handleImportByFile = useCallback(async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "application/json",
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      const ok = await confirmCustomSource();
      if (!ok) return;

      setBusy(true);
      try {
        const res = await fetch(asset.uri);
        const content = await res.text();
        await ConfigSourceService.addSourceByFile(content, asset.name);
        showToast({ message: "配置文件导入成功", type: "success" });
        reset();
        onImported();
      } catch (error) {
        showToast({
          message: error instanceof Error ? error.message : "导入失败",
          type: "error",
        });
      } finally {
        setBusy(false);
      }
    } catch (error) {
      showToast({
        message: error instanceof Error ? error.message : "选择文件失败",
        type: "error",
      });
    }
  }, [confirmCustomSource, reset, onImported, showToast]);

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={[styles.box, { backgroundColor: theme.surface }]}>
          <Text style={[styles.title, { color: theme.text }]}>导入配置源</Text>

          <Text style={[styles.label, { color: theme.textSecondary }]}>
            方式一：输入配置 URL
          </Text>
          <TextInput
            style={[styles.input, { color: theme.text, borderColor: theme.backgroundElement }]}
            placeholder="https://example.com/config/hbut-school.json"
            placeholderTextColor={theme.textSecondary}
            value={url}
            onChangeText={setUrl}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
          <TextInput
            style={[styles.input, { color: theme.text, borderColor: theme.backgroundElement }]}
            placeholder="显示名称（可选）"
            placeholderTextColor={theme.textSecondary}
            value={name}
            onChangeText={setName}
          />
          <TouchableOpacity
            style={[styles.btnPrimary, { opacity: busy ? 0.5 : 1 }]}
            disabled={busy}
            onPress={() => {
              void handleImportByUrl();
            }}
          >
            <Text style={styles.btnPrimaryText}>
              {busy ? "导入中..." : "通过 URL 导入"}
            </Text>
          </TouchableOpacity>

          <View style={styles.divider} />

          <Text style={[styles.label, { color: theme.textSecondary }]}>
            方式二：导入本地文件
          </Text>
          <Text style={[styles.hint, { color: theme.textSecondary }]}>
            支持配置源描述 JSON（含 url）或完整学校配置 JSON
          </Text>
          <TouchableOpacity
            style={[styles.btnSecondary, { borderColor: "#47a5fd" }]}
            disabled={busy}
            onPress={() => {
              void handleImportByFile();
            }}
          >
            <MaterialIcon name="file-upload-outline" size={18} color="#47a5fd" />
            <Text style={styles.btnSecondaryText}>选择 JSON 文件</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.btnClose}
            disabled={busy}
            onPress={handleClose}
          >
            <Text style={{ color: theme.textSecondary, fontSize: 15 }}>
              取消
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: 24,
  },
  box: { borderRadius: 16, padding: 20 },
  title: { fontSize: 18, fontWeight: "700", textAlign: "center", marginBottom: 16 },
  label: { fontSize: 13, marginBottom: 6, marginTop: 4 },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 8,
  },
  btnPrimary: {
    backgroundColor: "#47a5fd",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 4,
  },
  btnPrimaryText: { color: "#fff", fontSize: 15, fontWeight: "600" },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: "#ccc", marginVertical: 16 },
  hint: { fontSize: 12, marginBottom: 8 },
  btnSecondary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 12,
  },
  btnSecondaryText: { color: "#47a5fd", fontSize: 15, fontWeight: "600" },
  btnClose: { alignItems: "center", paddingVertical: 14, marginTop: 4 },
});

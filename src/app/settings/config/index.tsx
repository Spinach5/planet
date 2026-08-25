/**
 * 应用配置管理页（P5）。
 * 默认不加载任何配置——用户手动导入（URL / 本地文件）并激活后才生效。
 * 列表支持激活 / 更新 / 编辑 / 删除 / 导入。
 */
import { MaterialIcon } from "@/components/base/MaterialIcon";
import { HeadStatus } from "@/components/layout/HeadStatus";
import { ThemedText } from "@/components/themed/ThemedText";
import { ThemedView } from "@/components/themed/ThemedView";
import { useTheme } from "@/hooks/use-theme";
import { ConfigSourceService } from "@/service/api/ConfigSourceService";
import type { ConfigSource } from "@/config/schemas/types";
import { useToast } from "@/utils/toast";
import { LinearGradient } from "expo-linear-gradient";
import { router, Stack, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ImportSourceModal } from "./ImportSourceModal";

export default function ConfigSourcePage() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const [sources, setSources] = useState<ConfigSource[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [showImport, setShowImport] = useState(false);

  const isDark = theme.background === "#000000";
  const gradientColors: readonly [string, string, string] = isDark
    ? ["rgb(26,29,46)", "rgb(35,39,64)", "rgb(26,29,46)"]
    : ["#47a5fd", "#cce5ff", "#f2f5f9"];

  const reload = useCallback(async () => {
    try {
      const [list, active] = await Promise.all([
        ConfigSourceService.listSources(),
        ConfigSourceService.getActiveSource(),
      ]);
      setSources(list);
      setActiveId(active?.id ?? "");
    } catch {
      showToast({ message: "加载配置源失败", type: "error" });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const handleActivate = useCallback(
    async (source: ConfigSource) => {
      if (source.id === activeId) return;
      const confirmed = await new Promise<boolean>((resolve) =>
        Alert.alert(
          "激活配置源",
          `激活「${source.name}」？\n将注册该配置并立即生效。\n\n⚠️ 自定义配置源可能存在安全风险，请确认来源可信。`,
          [
            { text: "取消", onPress: () => resolve(false), style: "cancel" },
            { text: "激活", onPress: () => resolve(true) },
          ],
        ),
      );
      if (!confirmed) return;
      try {
        await ConfigSourceService.activateSource(source.id);
        showToast({ message: "配置源已激活", type: "success" });
        void reload();
      } catch (error) {
        showToast({
          message: error instanceof Error ? error.message : "激活失败",
          type: "error",
        });
      }
    },
    [activeId, reload, showToast],
  );

  const handleRefresh = useCallback(
    async (source: ConfigSource) => {
      try {
        showToast({ message: "正在更新配置...", type: "info" });
        const updated = await ConfigSourceService.refreshSource(source.id);
        showToast({
          message: `已更新至 ${updated.version}`,
          type: "success",
        });
        void reload();
      } catch (error) {
        showToast({
          message: error instanceof Error ? error.message : "更新失败",
          type: "error",
        });
      }
    },
    [reload, showToast],
  );

  const [editingSource, setEditingSource] = useState<ConfigSource | null>(null);

  const handleEdit = useCallback((source: ConfigSource) => {
    setEditingSource(source);
  }, []);

  const handleSaveEdit = useCallback(async () => {
    if (!editingSource) return;
    try {
      await ConfigSourceService.updateSource(editingSource.id, {
        name: editingSource.name,
      });
      showToast({ message: "已保存", type: "success" });
      setEditingSource(null);
      void reload();
    } catch (error) {
      showToast({
        message: error instanceof Error ? error.message : "保存失败",
        type: "error",
      });
    }
  }, [editingSource, reload, showToast]);

  const handleRemove = useCallback(
    async (source: ConfigSource) => {
      const confirmed = await new Promise<boolean>((resolve) =>
        Alert.alert("删除配置源", `确定删除「${source.name}」？`, [
          { text: "取消", onPress: () => resolve(false), style: "cancel" },
          { text: "删除", onPress: () => resolve(true), style: "destructive" },
        ]),
      );
      if (!confirmed) return;
      try {
        await ConfigSourceService.removeSource(source.id);
        showToast({ message: "已删除", type: "success" });
        void reload();
      } catch (error) {
        showToast({
          message: error instanceof Error ? error.message : "删除失败",
          type: "error",
        });
      }
    },
    [reload, showToast],
  );

  const isActive = (source: ConfigSource): boolean => source.id === activeId;

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <LinearGradient
        colors={gradientColors}
        locations={[0, 0.28, 1]}
        style={[styles.gradient, { paddingTop: insets.top + 8 }]}
      >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
        >
          <View style={styles.headerRow}>
            <TouchableOpacity onPress={() => router.back()}>
              <MaterialIcon name="arrow-left" size={24} color="#ffffff" />
            </TouchableOpacity>
            <HeadStatus text="应用配置" />
          </View>

          {loading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="large" color={theme.primary} />
            </View>
          ) : sources.length === 0 ? (
            <View style={styles.emptyBox}>
              <MaterialIcon
                name="file-question-outline"
                size={44}
                color={theme.textSecondary}
              />
              <ThemedText
                style={styles.emptyTitle}
                themeColor="textSecondary"
              >
                尚未导入任何配置
              </ThemedText>
              <ThemedText
                style={styles.emptyHint}
                themeColor="textSecondary"
              >
                请点击下方「导入配置源」，通过 URL 或本地 JSON 文件添加后激活
              </ThemedText>
            </View>
          ) : (
            <View style={[styles.group, { backgroundColor: theme.surface }]}>
              {sources.map((source, index) => (
                <View key={source.id}>
                  {index > 0 ? (
                    <View
                      style={[
                        styles.divider,
                        { backgroundColor: theme.backgroundElement },
                      ]}
                    />
                  ) : null}
                  <View style={styles.row}>
                    <View style={styles.rowLeft}>
                      <View style={styles.rowTitleRow}>
                        <ThemedText style={styles.rowLabel}>
                          {source.name}
                        </ThemedText>
                        {source.url ? (
                          <View style={styles.badgeRemote}>
                            <ThemedText style={styles.badgeRemoteText}>
                              远程
                            </ThemedText>
                          </View>
                        ) : (
                          <View style={styles.badgeLocal}>
                            <ThemedText style={styles.badgeLocalText}>
                              本地
                            </ThemedText>
                          </View>
                        )}
                        {isActive(source) ? (
                          <View style={styles.badgeActive}>
                            <ThemedText style={styles.badgeActiveText}>
                              当前
                            </ThemedText>
                          </View>
                        ) : null}
                      </View>
                      {source.url ? (
                        <ThemedText
                          style={styles.rowDesc}
                          themeColor="textSecondary"
                          numberOfLines={1}
                        >
                          {source.url}
                        </ThemedText>
                      ) : (
                        <ThemedText
                          style={styles.rowDesc}
                          themeColor="textSecondary"
                        >
                          本地导入 · 无需联网
                        </ThemedText>
                      )}
                      <ThemedText
                        style={styles.rowDesc}
                        themeColor="textSecondary"
                      >
                        v{source.version}
                        {source.lastUpdatedAt
                          ? ` · ${source.lastUpdatedAt.slice(0, 10)}`
                          : ""}
                      </ThemedText>
                    </View>

                    <View style={styles.rowActions}>
                      {!isActive(source) ? (
                        <TouchableOpacity
                          style={styles.actionBtn}
                          onPress={() => {
                            void handleActivate(source);
                          }}
                        >
                          <MaterialIcon
                            name="check-circle-outline"
                            size={18}
                            color="#47a5fd"
                          />
                        </TouchableOpacity>
                      ) : null}
                      {source.url ? (
                        <TouchableOpacity
                          style={styles.actionBtn}
                          onPress={() => {
                            void handleRefresh(source);
                          }}
                        >
                          <MaterialIcon
                            name="refresh"
                            size={18}
                            color="#47a5fd"
                          />
                        </TouchableOpacity>
                      ) : null}
                      <TouchableOpacity
                        style={styles.actionBtn}
                        onPress={() => handleEdit(source)}
                      >
                        <MaterialIcon
                          name="pencil-outline"
                          size={18}
                          color={theme.textSecondary}
                        />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.actionBtn}
                        onPress={() => {
                          void handleRemove(source);
                        }}
                      >
                        <MaterialIcon
                          name="delete-outline"
                          size={18}
                          color="#ff4d4f"
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          )}

          <TouchableOpacity
            style={[styles.importBtn, { backgroundColor: theme.surface }]}
            onPress={() => setShowImport(true)}
          >
            <MaterialIcon name="plus" size={20} color="#47a5fd" />
            <ThemedText style={styles.importText}>导入配置源</ThemedText>
          </TouchableOpacity>

          <View style={styles.tipBox}>
            <ThemedText style={styles.tipText} themeColor="textSecondary">
              App 默认不加载任何教务配置。导入并激活配置源后，教务接口（课表、成绩、考试等）才会生效。自定义配置源可能存在安全风险，请仅导入可信来源的配置。
            </ThemedText>
          </View>
        </ScrollView>
      </LinearGradient>

      <ImportSourceModal
        visible={showImport}
        onClose={() => setShowImport(false)}
        onImported={() => {
          setShowImport(false);
          void reload();
        }}
      />

      {/* 编辑配置源名称 Modal */}
      <Modal
        visible={editingSource !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingSource(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: theme.surface }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              编辑配置源
            </Text>
            <TextInput
              style={[
                styles.modalInput,
                { color: theme.text, borderColor: theme.backgroundElement },
              ]}
              value={editingSource?.name ?? ""}
              onChangeText={(text) =>
                setEditingSource((prev) =>
                  prev ? { ...prev, name: text } : prev,
                )
              }
              placeholder="配置源名称"
              placeholderTextColor={theme.textSecondary}
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={styles.modalBtn}
                onPress={() => setEditingSource(null)}
              >
                <Text style={{ fontSize: 16, color: theme.text }}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalBtn}
                onPress={() => {
                  void handleSaveEdit();
                }}
              >
                <Text style={{ fontSize: 16, color: "#47a5fd", fontWeight: "600" }}>
                  保存
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  gradient: { flex: 1 },
  scrollView: { flex: 1, paddingHorizontal: 8 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
  },
  loadingBox: {
    marginTop: 80,
    alignItems: "center",
  },
  emptyBox: {
    marginHorizontal: 12,
    marginTop: 48,
    borderRadius: 12,
    paddingVertical: 40,
    paddingHorizontal: 24,
    alignItems: "center",
  },
  emptyTitle: { fontSize: 16, fontWeight: "600", marginTop: 12 },
  emptyHint: { fontSize: 13, marginTop: 8, textAlign: "center", lineHeight: 20 },
  group: {
    marginHorizontal: 12,
    borderRadius: 12,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowLeft: { flex: 1, marginRight: 8 },
  rowTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowLabel: { fontSize: 15, fontWeight: "500" },
  rowDesc: { fontSize: 12, marginTop: 3 },
  rowActions: { flexDirection: "row", alignItems: "center", gap: 14 },
  actionBtn: { padding: 2 },
  badgeRemote: {
    backgroundColor: "rgba(71,165,253,0.12)",
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  badgeRemoteText: { fontSize: 10, color: "#47a5fd" },
  badgeLocal: {
    backgroundColor: "rgba(255,165,0,0.15)",
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  badgeLocalText: { fontSize: 10, color: "#ffa500" },
  badgeActive: {
    backgroundColor: "rgba(7,193,96,0.15)",
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  badgeActiveText: { fontSize: 10, color: "#07c160" },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  importBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginHorizontal: 12,
    marginTop: 16,
    borderRadius: 12,
    paddingVertical: 14,
  },
  importText: { fontSize: 15, fontWeight: "600", color: "#47a5fd" },
  tipBox: {
    marginHorizontal: 16,
    marginTop: 14,
  },
  tipText: { fontSize: 12, lineHeight: 18 },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: 40,
  },
  modalBox: { borderRadius: 16, padding: 24 },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 16,
    textAlign: "center",
  },
  modalInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  modalBtns: { flexDirection: "row", justifyContent: "space-around", marginTop: 20 },
  modalBtn: { paddingVertical: 10, paddingHorizontal: 30 },
});

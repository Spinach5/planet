import DetailModal from "@/components/base/DetailModal";
import { PageHeader } from "@/components/business/PageHeader";
import { useTheme } from "@/hooks/use-theme";
import {
    getMaterialClasses,
    getMaterialList,
    getMaterialSemesters,
    type ClassItem,
    type MaterialItem,
} from "@/service/server/materials";
import userManager from "@/service/userInfo";
import { runtimeLogger } from "@/utils/runtimeLogger";
import { useToast } from "@/utils/toast";
import { LinearGradient } from "expo-linear-gradient";
import { Stack, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    Image,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { ActivityIndicator } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const ISBN_BASE = process.env.EXPO_PUBLIC_ISBN_BASE ?? "https://data.isbn.work";
const ISBN_KEY = process.env.EXPO_PUBLIC_ISBN_KEY ?? "";

type AuthState = "checking" | "ok" | "need-login" | "need-register";

export default function MaterialsPage() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const initialized = useRef(false);

  const [authState, setAuthState] = useState<AuthState>("checking");
  const [semesterList, setSemesterList] = useState<string[]>([]);
  const [classList, setClassList] = useState<ClassItem[]>([]);
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [initError, setInitError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [semesterIdx, setSemesterIdx] = useState(0);
  const [classKeyword, setClassKeyword] = useState("");
  const [selectedClassItem, setSelectedClassItem] = useState<ClassItem | null>(
    null,
  );
  const [showClassSuggestions, setShowClassSuggestions] = useState(false);
  const [showSemesterPicker, setShowSemesterPicker] = useState(false);

  const [showDetail, setShowDetail] = useState(false);
  const [currentMaterial, setCurrentMaterial] = useState<MaterialItem | null>(
    null,
  );
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [coverLoading, setCoverLoading] = useState(false);

  const semesterOptions = useMemo(
    () => ["请选择学期", ...semesterList],
    [semesterList],
  );

  const filteredClassSuggestions = useMemo(() => {
    if (!classKeyword) return classList.slice(0, 10);
    const keyword = classKeyword.toLowerCase();
    return classList
      .filter((c) => c.class_name.toLowerCase().includes(keyword))
      .slice(0, 10);
  }, [classKeyword, classList]);

  useFocusEffect(
    useCallback(() => {
      const isLoggedIn = userManager.checkLogin();
      const hasServerToken = !!userManager.getServerToken();
      if (!isLoggedIn) {
        setAuthState("need-login");
      } else if (!hasServerToken) {
        setAuthState("need-register");
      } else {
        setAuthState("ok");
      }
    }, []),
  );

  const initData = useCallback(
    async (forceRefresh = false) => {
      if (authState !== "ok") return;
      try {
        const [semesters, classes] = await Promise.all([
          getMaterialSemesters(forceRefresh),
          getMaterialClasses(forceRefresh),
        ]);
        setSemesterList(semesters);
        setClassList(classes);
      } catch {
        setInitError(true);
        showToast({ message: "获取数据失败", type: "error" });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authState, showToast],
  );

  useEffect(() => {
    if (authState !== "ok") return;
    if (initialized.current) return;
    initialized.current = true;
    void initData();
  }, [authState, initData]);

  const fetchMaterialList = useCallback(async () => {
    if (authState !== "ok") return;
    setLoading(true);
    try {
      const selectedSemester =
        semesterIdx > 0 ? semesterList[semesterIdx - 1] : null;
      const selectedClass = selectedClassItem
        ? selectedClassItem.class_name
        : null;

      if (selectedSemester) {
        const result = await getMaterialList({
          semester: selectedSemester,
          class_name: selectedClass ?? undefined,
        });
        setMaterials(result.materials);
      }
    } catch {
      showToast({ message: "查询失败", type: "error" });
    } finally {
      setLoading(false);
    }
  }, [authState, semesterIdx, selectedClassItem, semesterList, showToast]);

  const handleSearch = useCallback(async () => {
    if (semesterIdx === 0) {
      showToast({ message: "请先选择学期", type: "warning" });
      return;
    }
    setShowClassSuggestions(false);
    await fetchMaterialList();
  }, [semesterIdx, fetchMaterialList, showToast]);

  const fetchIsbnCover = useCallback(async (isbnCode: string) => {
    if (!isbnCode) {
      setCoverUrl(null);
      return;
    }
    setCoverLoading(true);
    setCoverUrl(null);
    try {
      const apiUrl = `${ISBN_BASE}/openApi/getInfoByIsbn?isbn=${encodeURIComponent(isbnCode)}&appKey=${encodeURIComponent(ISBN_KEY)}`;
      const res = await fetch(apiUrl);
      const json = (await res.json()) as {
        success?: boolean;
        code?: number;
        data?: { pictures?: string | string[] };
      };
      if (json.success && json.code === 0 && json.data) {
        let pics: string[] = [];
        try {
          pics =
            typeof json.data.pictures === "string"
              ? (JSON.parse(json.data.pictures) as string[])
              : (json.data.pictures ?? []);
        } catch {
          /* ignore */
        }
        if (Array.isArray(pics) && pics.length > 0) {
          setCoverUrl(pics[0]);
        } else {
          setCoverUrl(null);
        }
      } else {
        setCoverUrl(null);
      }
    } catch (error) {
      runtimeLogger.error("Material", "获取教材封面失败", error);
      setCoverUrl(null);
    } finally {
      setCoverLoading(false);
    }
  }, []);

  const handleMaterialClick = useCallback(
    (material: MaterialItem) => {
      setCurrentMaterial(material);
      setShowDetail(true);
      void fetchIsbnCover(material.isbn);
    },
    [fetchIsbnCover],
  );

  const isDark = theme.background === "#000000";
  const gradientColors = isDark
    ? (["rgb(26,29,46)", "rgb(35,39,64)", "rgb(26,29,46)"] as const)
    : (["#47a5fd", "#cce5ff", "#f2f5f9"] as const);

  return (
    <View style={st.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <LinearGradient
        colors={gradientColors}
        locations={[0, 0.28, 1]}
        style={[st.gradient, { paddingTop: insets.top + 8 }]}
      >
        <PageHeader title="教材查询" />

        <ScrollView
          style={st.scrollView}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void initData(true);
              }}
              colors={["#47a5fd"]}
              tintColor="#47a5fd"
            />
          }
        >
          {/* Auth states */}
          {authState === "checking" ? (
            <View style={st.empty}>
              <ActivityIndicator size="large" color={theme.primary} />
            </View>
          ) : authState === "need-login" ? (
            <View style={st.empty}>
              <Text style={[st.emptyText, { color: theme.textSecondary }]}>
                请先登录
              </Text>
            </View>
          ) : authState === "need-register" ? (
            <View style={st.empty}>
              <Text style={[st.emptyText, { color: theme.textSecondary }]}>
                请先在设置中注册拓展功能
              </Text>
            </View>
          ) : (
            <>
              {/* Semester picker */}
              <View style={st.filterBar}>
                <TouchableOpacity
                  style={[st.filterItem, st.filterItemBordered]}
                  onPress={() => setShowSemesterPicker(true)}
                >
                  <Text style={st.filterLabel}>学期</Text>
                  <View style={st.filterValueRow}>
                    <Text style={[st.filterText, { color: theme.text }]}>
                      {semesterOptions[semesterIdx]}
                    </Text>
                    <Text style={st.filterArrow}>&#9660;</Text>
                  </View>
                </TouchableOpacity>
              </View>

              {/* Class input */}
              <View style={st.filterBar}>
                <View style={st.filterItem}>
                  <Text style={st.filterLabel}>班级</Text>
                  <View style={st.classInputRow}>
                    <TextInput
                      style={[st.classInput, { color: theme.text }]}
                      value={classKeyword}
                      placeholder="输入班级名称搜索"
                      placeholderTextColor="#bbb"
                      onChangeText={(text) => {
                        setClassKeyword(text);
                        setShowClassSuggestions(true);
                        if (!text) setSelectedClassItem(null);
                      }}
                      onFocus={() => setShowClassSuggestions(true)}
                      returnKeyType="search"
                    />
                    {classKeyword ? (
                      <TouchableOpacity
                        style={st.clearBtn}
                        onPress={() => {
                          setClassKeyword("");
                          setSelectedClassItem(null);
                          setShowClassSuggestions(false);
                        }}
                      >
                        <Text style={st.clearIcon}>&#10005;</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              </View>

              {/* Class suggestions dropdown */}
              {showClassSuggestions && filteredClassSuggestions.length > 0 ? (
                <View style={st.suggestionsWrapper}>
                  <TouchableOpacity
                    style={StyleSheet.absoluteFill}
                    activeOpacity={1}
                    onPress={() => setShowClassSuggestions(false)}
                  />
                  <View
                    style={[st.suggestions, { backgroundColor: theme.surface }]}
                  >
                    {filteredClassSuggestions.map((item) => (
                      <TouchableOpacity
                        key={item.class_id}
                        style={st.suggestionItem}
                        activeOpacity={0.6}
                        onPress={() => {
                          setSelectedClassItem(item);
                          setClassKeyword(item.class_name);
                          setShowClassSuggestions(false);
                        }}
                      >
                        <Text
                          style={[st.suggestionName, { color: theme.text }]}
                        >
                          {item.class_name}
                        </Text>
                        <Text style={st.suggestionMajor}>{item.major}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              ) : null}
              {showClassSuggestions &&
              filteredClassSuggestions.length === 0 &&
              classKeyword ? (
                <View style={st.suggestionsWrapper}>
                  <TouchableOpacity
                    style={StyleSheet.absoluteFill}
                    activeOpacity={1}
                    onPress={() => setShowClassSuggestions(false)}
                  />
                  <View
                    style={[
                      st.suggestions,
                      st.suggestionsEmpty,
                      { backgroundColor: theme.surface },
                    ]}
                  >
                    <Text style={st.noResult}>未找到匹配的班级</Text>
                  </View>
                </View>
              ) : null}

              {/* Search button */}
              <View style={[st.filterBar, { paddingTop: 0 }]}>
                <TouchableOpacity
                  style={[st.filterItem, st.filterItemBordered, st.searchBtn]}
                  onPress={handleSearch}
                >
                  <Text style={st.searchBtnText}>查询教材</Text>
                </TouchableOpacity>
              </View>

              {/* Material list */}
              {initError ? (
                <View style={st.empty}>
                  <Text style={[st.emptyText, { color: theme.textSecondary }]}>
                    加载失败
                  </Text>
                </View>
              ) : loading && materials.length === 0 ? (
                <View style={st.empty}>
                  <ActivityIndicator size="large" color={theme.primary} />
                </View>
              ) : materials.length === 0 ? (
                <View style={st.empty}>
                  <Text style={[st.emptyText, { color: theme.textSecondary }]}>
                    暂无教材数据
                  </Text>
                </View>
              ) : (
                <View style={st.materialList}>
                  {materials.map((item, index) => (
                    <TouchableOpacity
                      key={item.book_id || `material-${String(index)}`}
                      style={[
                        st.materialCard,
                        { backgroundColor: theme.surface },
                      ]}
                      activeOpacity={0.7}
                      onPress={() => handleMaterialClick(item)}
                    >
                      <Text style={[st.cardTitle, { color: theme.text }]}>
                        {item.title}
                      </Text>
                      <View style={st.cardMeta}>
                        {item.author ? (
                          <Text
                            style={[
                              st.metaItem,
                              { color: theme.textSecondary },
                            ]}
                          >
                            <Text style={st.metaLabel}>作者：</Text>
                            {item.author}
                          </Text>
                        ) : null}
                        {item.publisher ? (
                          <Text
                            style={[
                              st.metaItem,
                              { color: theme.textSecondary },
                            ]}
                          >
                            <Text style={st.metaLabel}>出版社：</Text>
                            {item.publisher}
                          </Text>
                        ) : null}
                        {item.isbn ? (
                          <Text
                            style={[
                              st.metaItem,
                              { color: theme.textSecondary },
                            ]}
                          >
                            <Text style={st.metaLabel}>ISBN：</Text>
                            {item.isbn}
                          </Text>
                        ) : null}
                      </View>
                      <Text style={st.cardPrice}>¥{item.price || 0}</Text>
                      {item.extra_info ? (
                        <Text style={st.cardExtra}>{item.extra_info}</Text>
                      ) : null}
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </>
          )}
        </ScrollView>
      </LinearGradient>

      {/* Semester picker modal */}
      {showSemesterPicker ? (
        <View style={st.modalOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setShowSemesterPicker(false)}
          />
          <View style={[st.modalContent, { backgroundColor: theme.surface }]}>
            <Text style={[st.modalTitle, { color: theme.text }]}>选择学期</Text>
            <ScrollView style={{ maxHeight: 300 }}>
              {semesterOptions.map((sem, idx) => {
                const sel = semesterIdx === idx;
                return (
                  <TouchableOpacity
                    key={sem}
                    style={[
                      st.semesterItem,
                      sel && {
                        backgroundColor: theme.backgroundSelected,
                      },
                    ]}
                    onPress={() => {
                      setSemesterIdx(idx);
                      setSelectedClassItem(null);
                      setClassKeyword("");
                      setShowSemesterPicker(false);
                    }}
                  >
                    <Text
                      style={[
                        st.semesterRadio,
                        {
                          color: sel ? "#47a5fd" : theme.textSecondary,
                        },
                      ]}
                    >
                      {sel ? "\u25C9" : "\u25CB"}
                    </Text>
                    <Text style={[st.semesterItemText, { color: theme.text }]}>
                      {sem}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      ) : null}

      {/* Detail modal */}
      {showDetail && currentMaterial ? (
        <DetailModal
          visible={showDetail}
          title={currentMaterial.title}
          onClose={() => setShowDetail(false)}
        >
          {/* Cover */}
          <View style={st.detailCoverRow}>
            <Text style={[st.detailLabel, { color: theme.textSecondary }]}>
              封面
            </Text>
            <View style={st.detailCoverWrapper}>
              {coverLoading ? (
                <View style={st.coverPlaceholder}>
                  <Text style={st.coverPlaceholderText}>加载中...</Text>
                </View>
              ) : coverUrl ? (
                <Image
                  source={{ uri: coverUrl }}
                  style={st.detailCover}
                  resizeMode="contain"
                />
              ) : (
                <View style={st.coverPlaceholder}>
                  <Text style={st.coverPlaceholderText}>未知</Text>
                </View>
              )}
            </View>
          </View>
          {/* Detail rows */}
          <View style={st.detailRow}>
            <Text style={[st.detailLabel, { color: theme.textSecondary }]}>
              ISBN
            </Text>
            <Text style={[st.detailValue, { color: theme.text }]}>
              {currentMaterial.isbn || "-"}
            </Text>
          </View>
          <View style={st.detailRow}>
            <Text style={[st.detailLabel, { color: theme.textSecondary }]}>
              作者
            </Text>
            <Text style={[st.detailValue, { color: theme.text }]}>
              {currentMaterial.author || "-"}
            </Text>
          </View>
          <View style={st.detailRow}>
            <Text style={[st.detailLabel, { color: theme.textSecondary }]}>
              出版社
            </Text>
            <Text style={[st.detailValue, { color: theme.text }]}>
              {currentMaterial.publisher || "-"}
            </Text>
          </View>
          <View style={st.detailRow}>
            <Text style={[st.detailLabel, { color: theme.textSecondary }]}>
              价格
            </Text>
            <Text style={[st.detailValue, { color: "#e74c3c" }]}>
              ¥{currentMaterial.price || 0}
            </Text>
          </View>
          <View style={st.detailRow}>
            <Text style={[st.detailLabel, { color: theme.textSecondary }]}>
              学期
            </Text>
            <Text style={[st.detailValue, { color: theme.text }]}>
              {currentMaterial.semester || "-"}
            </Text>
          </View>
          {currentMaterial.extra_info ? (
            <View style={st.detailRow}>
              <Text style={[st.detailLabel, { color: theme.textSecondary }]}>
                备注
              </Text>
              <Text style={[st.detailValue, { color: theme.text }]}>
                {currentMaterial.extra_info}
              </Text>
            </View>
          ) : null}
          {currentMaterial.classes.length > 0 ? (
            <View style={st.detailClassesRow}>
              <Text style={[st.detailLabel, { color: theme.textSecondary }]}>
                适用班级
              </Text>
              <View style={st.classesTags}>
                {currentMaterial.classes.map((cls) => (
                  <View key={cls} style={st.classTag}>
                    <Text style={st.classTagText}>{cls}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </DetailModal>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  container: { flex: 1 },
  gradient: { flex: 1 },
  scrollView: { flex: 1, paddingHorizontal: 8 },

  // Empty / loading
  empty: { alignItems: "center", paddingTop: 80 },
  emptyText: { fontSize: 16, marginTop: 12 },

  // Filter bar
  filterBar: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  filterItem: {
    backgroundColor: "#f5f5f5",
    borderRadius: 12,
    padding: 8,
  },
  filterItemBordered: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e8e8e8",
  },
  filterLabel: {
    fontSize: 12,
    color: "#999",
  },
  filterValueRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  filterText: {
    fontSize: 14,
    fontWeight: "700",
  },
  filterArrow: {
    fontSize: 10,
    color: "#999",
  },

  // Class input
  classInputRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
  },
  classInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 4,
    minHeight: 24,
  },
  clearBtn: {
    width: 20,
    height: 20,
    backgroundColor: "#e0e0e0",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 6,
  },
  clearIcon: {
    fontSize: 10,
    color: "#fff",
  },

  // Class suggestions
  suggestionsWrapper: {
    marginHorizontal: 12,
    marginBottom: 8,
  },
  suggestions: {
    borderRadius: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 4,
    maxHeight: 200,
    overflow: "hidden",
  },
  suggestionsEmpty: {
    padding: 12,
    alignItems: "center",
  },
  noResult: {
    fontSize: 14,
    color: "#999",
  },
  suggestionItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#f5f5f5",
  },
  suggestionName: {
    fontSize: 14,
    flex: 1,
  },
  suggestionMajor: {
    fontSize: 12,
    color: "#999",
    marginLeft: 8,
  },

  // Search button
  searchBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
  },
  searchBtnText: {
    fontSize: 14,
    color: "#47a5fd",
    fontWeight: "700",
  },

  // Material list
  materialList: {
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  materialCard: {
    borderRadius: 16,
    padding: 12,
    marginBottom: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 6,
  },
  cardMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 6,
  },
  metaItem: {
    fontSize: 12,
  },
  metaLabel: {
    color: "#999",
  },
  cardPrice: {
    fontSize: 18,
    color: "#e74c3c",
    fontWeight: "700",
  },
  cardExtra: {
    fontSize: 12,
    color: "#888",
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#f0f0f0",
  },

  // Detail cover
  detailCoverRow: {
    flexDirection: "row",
    paddingVertical: 8,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#f5f5f5",
    alignItems: "flex-start",
  },
  detailLabel: {
    fontSize: 14,
    width: 70,
    flexShrink: 0,
  },
  detailCoverWrapper: {
    flex: 1,
    alignItems: "center",
  },
  detailCover: {
    width: 120,
    height: 160,
    borderRadius: 8,
  },
  coverPlaceholder: {
    width: 120,
    height: 160,
    backgroundColor: "#f5f5f5",
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#ddd",
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  coverPlaceholderText: {
    fontSize: 13,
    color: "#999",
  },

  // Detail rows
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(128,128,128,0.15)",
  },
  detailValue: {
    fontSize: 14,
    flex: 1,
    textAlign: "right",
  },

  // Detail classes
  detailClassesRow: {
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(128,128,128,0.15)",
  },
  classesTags: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 4,
  },
  classTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: "#e3f2fd",
    borderRadius: 8,
  },
  classTagText: {
    fontSize: 11,
    color: "#1565c0",
  },

  // Semester picker modal
  modalOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: 40,
    zIndex: 100,
  },
  modalContent: { borderRadius: 16, padding: 20 },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 16,
  },
  semesterItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  semesterRadio: {
    fontSize: 16,
  },
  semesterItemText: { fontSize: 16 },
});

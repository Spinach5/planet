import { MaterialIcon } from "@/components/base/MaterialIcon";
import { EmptyState } from "@/components/business/EmptyState";
import { GradientScreen } from "@/components/business/GradientScreen";
import { ListSkeleton } from "@/components/business/ListSkeleton";
import { LoginPrompt } from "@/components/business/LoginPrompt";
import { PageHeader } from "@/components/business/PageHeader";
import { RetryView } from "@/components/business/RetryView";
import { SearchBar } from "@/components/business/SearchBar";
import { ThemedText } from "@/components/themed/ThemedText";
import { ThemedView } from "@/components/themed/ThemedView";
import { useTheme } from "@/hooks/use-theme";
import {
    getNoticeFilterOptions,
    getNoticeList,
    SessionExpiredError,
    stripHtml,
    type NotificationItem,
} from "@/service/hubt/notification";
import userManager from "@/service/userInfo";
import { getColorFromName } from "@/utils/common/hash";
import { runtimeLogger } from "@/utils/runtimeLogger";
import { useToast } from "@/utils/toast";
import { router, Stack, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
    FlatList,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { ActivityIndicator, Button } from "react-native-paper";

/** 搜索输入长度上限 */
const MAX_KEYWORD_LENGTH = 100;
/** 筛选条件变更自动查询防抖时长 */
const AUTO_QUERY_DEBOUNCE = 500;

type ListState =
  | "idle"
  | "loading"
  | "loading-more"
  | "success"
  | "empty"
  | "error";

interface OptionItem {
  value: string;
  text: string;
}

interface PickerState {
  title: string;
  options: OptionItem[];
  selectedValue: string;
  onSelect: (value: string) => void;
}

/** 字典 → 有序下拉列表（空 value「全部」恒在最前） */
function toOrderedList(dict: Record<string, string>): OptionItem[] {
  const entries = Object.entries(dict);
  return [
    ...entries.filter(([k]) => k === ""),
    ...entries.filter(([k]) => k !== ""),
  ].map(([value, text]) => ({ value, text }));
}

function NoticeCard({
  item,
  onPress,
}: {
  item: NotificationItem;
  onPress: () => void;
}) {
  const theme = useTheme();
  const read = item.dqstatus === "1";
  const typeName =
    [item.noticeTypeName, item.noticeType, "通知"].find(Boolean) ?? "通知";
  const typeColor = getColorFromName(typeName);

  return (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: theme.surface }]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <ThemedText style={styles.cardTitle} numberOfLines={2}>
        {item.title}
      </ThemedText>
      <ThemedText style={styles.cardDate} themeColor="textSecondary">
        {item.releaseDate}
      </ThemedText>
      <View style={styles.cardMetaRow}>
        <View style={styles.readRow}>
          <View
            style={[
              styles.readDot,
              { backgroundColor: read ? "#07c160" : "#bbb" },
            ]}
          />
          <ThemedText style={styles.readText} themeColor="textSecondary">
            {read ? "已读" : "未读"}
          </ThemedText>
        </View>
        <Text style={[styles.cardType, { color: typeColor }]} numberOfLines={1}>
          {typeName}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

export default function NotificationPage() {
  const theme = useTheme();
  const { showToast } = useToast();
  const [isLoggedIn, setIsLoggedIn] = useState(userManager.checkLogin());

  const [listState, setListState] = useState<ListState>("idle");
  const [list, setList] = useState<NotificationItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);

  const [keyword, setKeyword] = useState("");
  const [typeValue, setTypeValue] = useState("");
  const [noticeTypeValue, setNoticeTypeValue] = useState("");

  const [typeOptions, setTypeOptions] = useState<Record<string, string>>({});
  const [noticeTypeOptions, setNoticeTypeOptions] = useState<
    Record<string, string>
  >({});
  const [filterReady, setFilterReady] = useState(false);

  const [detail, setDetail] = useState<NotificationItem | null>(null);
  const [picker, setPicker] = useState<PickerState | null>(null);

  // 请求竞态保护：最新请求优先
  const seqRef = useRef(0);
  // 单飞保护：请求进行中不重复发请求
  const fetchLockRef = useRef(false);
  const pendingRef = useRef(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listRef = useRef<FlatList<NotificationItem>>(null);
  // 用于 runQuery 内部的延迟重跑调用（避免闭包自引用影响 memoization）
  const runQueryRef = useRef<
    ((targetPage: number, reason: string) => Promise<void>) | null
  >(null);

  // 始终引用最新筛选条件与登录态，避免异步回调读到过期闭包
  const filtersRef = useRef({ keyword: "", type: "", noticeType: "" });
  const isLoggedInRef = useRef(isLoggedIn);
  const cancelledRef = useRef(false);

  useEffect(() => {
    runtimeLogger.info("Notification", "进入通知页面");
  }, []);

  useEffect(
    () => () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    },
    [],
  );

  // 页面聚焦时同步刷新登录态
  useFocusEffect(
    useCallback(() => {
      setIsLoggedIn(userManager.checkLogin());
    }, []),
  );

  // 未登录：清空列表与选项，展示空状态（不发起任何网络请求）
  useEffect(() => {
    if (isLoggedIn) return;
    const timer = setTimeout(() => {
      seqRef.current++;
      pendingRef.current = false;
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      setList([]);
      setListState("idle");
      setPage(1);
      setTotalPages(0);
      setTypeOptions({});
      setNoticeTypeOptions({});
      setFilterReady(false);
      runtimeLogger.info("Notification", "未登录，展示空状态");
    }, 0);
    return () => clearTimeout(timer);
  }, [isLoggedIn]);

  const runQuery = useCallback(
    async (targetPage: number, reason: string) => {
      if (!isLoggedInRef.current) return;
      if (fetchLockRef.current) {
        pendingRef.current = true;
        runtimeLogger.info("Notification", "列表请求进行中，本次触发挂起", {
          reason,
          targetPage,
        });
        return;
      }
      fetchLockRef.current = true;
      const seq = ++seqRef.current;
      setListState(targetPage === 1 ? "loading" : "loading-more");
      runtimeLogger.info("Notification", "触发查询", {
        reason,
        targetPage,
        ...filtersRef.current,
      });

      const { keyword: content, type, noticeType } = filtersRef.current;
      try {
        const data = await getNoticeList({
          page: targetPage,
          content,
          type,
          noticeType,
        });
        if (seqRef.current !== seq) return; // 过期响应直接丢弃
        setList(data.list);
        setPage(data.page);
        setTotalPages(data.totalPages);
        setListState(data.list.length > 0 ? "success" : "empty");
        runtimeLogger.info("Notification", "查询成功", {
          reason,
          page: data.page,
          totalPages: data.totalPages,
          total: data.total,
          count: data.list.length,
        });
        if (targetPage !== 1) {
          listRef.current?.scrollToOffset({ offset: 0, animated: true });
        }
      } catch (error) {
        if (seqRef.current !== seq) return;
        if (error instanceof SessionExpiredError) {
          runtimeLogger.error("Notification", "登录已过期，请重新登录", {
            error: error.message,
          });
          showToast({ message: "登录已过期，请重新登录", type: "error" });
          setIsLoggedIn(false);
          router.push("/login");
          return;
        }
        runtimeLogger.error("Notification", "查询失败", {
          error: error instanceof Error ? error.message : String(error),
          reason,
          targetPage,
        });
        if (targetPage === 1) {
          setListState("error");
        } else {
          // 翻页失败：保持当前页不变
          setListState("success");
          showToast({ message: "加载失败，请重试", type: "error" });
        }
      } finally {
        fetchLockRef.current = false;
        if (pendingRef.current) {
          pendingRef.current = false;
          runtimeLogger.info(
            "Notification",
            "挂起期间条件已变化，从第 1 页重跑",
          );
          void runQueryRef.current?.(1, "pending");
        }
      }
    },
    [showToast],
  );

  // 渲染后同步最新筛选条件/登录态/查询函数到 ref，避免异步回调读到过期闭包
  useEffect(() => {
    filtersRef.current = {
      keyword: keyword.trim().slice(0, MAX_KEYWORD_LENGTH),
      type: typeValue,
      noticeType: noticeTypeValue,
    };
    isLoggedInRef.current = isLoggedIn;
    runQueryRef.current = runQuery;
  });

  // 登录后：加载筛选选项 → 触发首次查询
  useEffect(() => {
    if (!isLoggedIn) return;
    cancelledRef.current = false;
    void (async () => {
      try {
        const options = await getNoticeFilterOptions();
        if (cancelledRef.current) return;
        setTypeOptions(options.typeOptions);
        setNoticeTypeOptions(options.noticeTypeOptions);
        runtimeLogger.info("Notification", "筛选选项就绪", {
          isFallback: !!options.isFallback,
          typeCount: Object.keys(options.typeOptions).length,
          noticeTypeCount: Object.keys(options.noticeTypeOptions).length,
        });
        if (options.isFallback) {
          showToast({ message: "选项加载失败，使用默认选项", type: "warning" });
        }
        // 选中项在新字典中不存在时回退为「全部」
        setTypeValue((prev) => (prev in options.typeOptions ? prev : ""));
        setNoticeTypeValue((prev) =>
          prev in options.noticeTypeOptions ? prev : "",
        );
        setFilterReady(true);
        runtimeLogger.info("Notification", "筛选选项就绪，触发首次查询");
        void runQuery(1, "auto-init");
      } catch (error) {
        if (cancelledRef.current) return;
        if (error instanceof SessionExpiredError) {
          runtimeLogger.error("Notification", "登录已过期，请重新登录", {
            error: error.message,
          });
          showToast({ message: "登录已过期，请重新登录", type: "error" });
          setIsLoggedIn(false);
          router.push("/login");
        }
      }
    })();
    return () => {
      cancelledRef.current = true;
    };
  }, [isLoggedIn, runQuery, showToast]);

  // 筛选条件变更：页码重置为 1 + 防抖自动查询
  const scheduleAutoQuery = useCallback(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      void runQuery(1, "filter-change");
    }, AUTO_QUERY_DEBOUNCE);
  }, [runQuery]);

  const handleKeywordChange = useCallback(
    (text: string) => {
      setKeyword(
        text.length > MAX_KEYWORD_LENGTH
          ? text.slice(0, MAX_KEYWORD_LENGTH)
          : text,
      );
      setPage(1);
      scheduleAutoQuery();
    },
    [scheduleAutoQuery],
  );

  const handleClear = useCallback(() => {
    setKeyword("");
    setPage(1);
    // 立即同步 ref（effect 同步在 re-render 后才执行，此处需手动更新）
    filtersRef.current = {
      keyword: "",
      type: typeValue,
      noticeType: noticeTypeValue,
    };
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    void runQuery(1, "clear");
  }, [runQuery, typeValue, noticeTypeValue]);

  const handleSearch = useCallback(() => {
    if (fetchLockRef.current) return;
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    void runQuery(1, "search");
  }, [runQuery]);

  const handleTypeChange = useCallback(
    (value: string) => {
      setTypeValue(value);
      setPage(1);
      scheduleAutoQuery();
    },
    [scheduleAutoQuery],
  );

  const handleNoticeTypeChange = useCallback(
    (value: string) => {
      setNoticeTypeValue(value);
      setPage(1);
      scheduleAutoQuery();
    },
    [scheduleAutoQuery],
  );

  const handlePrev = useCallback(() => {
    if (page <= 1) return;
    runtimeLogger.info("Notification", "翻页", { from: page, to: page - 1 });
    void runQuery(page - 1, "prev");
  }, [page, runQuery]);

  const handleNext = useCallback(() => {
    if (page >= totalPages) return;
    runtimeLogger.info("Notification", "翻页", { from: page, to: page + 1 });
    void runQuery(page + 1, "next");
  }, [page, totalPages, runQuery]);

  const openDetail = useCallback((item: NotificationItem) => {
    runtimeLogger.info("Notification", "打开通知详情", {
      id: item.id,
      title: item.title,
    });
    setDetail(item);
  }, []);

  const closeDetail = useCallback(() => {
    if (detail)
      runtimeLogger.info("Notification", "关闭通知详情", { id: detail.id });
    setDetail(null);
  }, [detail]);

  const fetching = listState === "loading" || listState === "loading-more";

  const typeList = toOrderedList(typeOptions);
  const noticeTypeList = toOrderedList(noticeTypeOptions);

  const renderFooter = () => {
    if (listState === "loading-more") {
      return (
        <View style={styles.footer}>
          <ActivityIndicator size="small" color={theme.primary} />
          <ThemedText style={styles.footerText} themeColor="textSecondary">
            加载更多...
          </ThemedText>
        </View>
      );
    }
    if (list.length > 0 && totalPages > 0 && page >= totalPages) {
      return (
        <View style={styles.footer}>
          <ThemedText style={styles.footerText} themeColor="textSecondary">
            — 已加载全部 —
          </ThemedText>
        </View>
      );
    }
    return null;
  };

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <GradientScreen header={<PageHeader title="通知" />}>
        {!isLoggedIn ? (
          <LoginPrompt />
        ) : (
          <>
            {/* 筛选区 */}
            <View style={styles.filterArea}>
              <SearchBar
                value={keyword}
                onChangeText={handleKeywordChange}
                placeholder="搜索通知内容"
                onSubmit={handleSearch}
                onClear={handleClear}
              />
              <TouchableOpacity
                style={[styles.selectBtn, { backgroundColor: theme.surface }]}
                disabled={!filterReady}
                onPress={() =>
                  setPicker({
                    title: "查询类型",
                    options: typeList,
                    selectedValue: typeValue,
                    onSelect: handleTypeChange,
                  })
                }
              >
                <ThemedText
                  style={styles.selectLabel}
                  themeColor="textSecondary"
                >
                  查询类型
                </ThemedText>
                <View style={styles.selectValueRow}>
                  <ThemedText style={styles.selectValue} numberOfLines={1}>
                    {filterReady
                      ? (typeOptions[typeValue] ?? "全部")
                      : "加载中..."}
                  </ThemedText>
                  <MaterialIcon
                    name="chevron-down"
                    size={16}
                    color={theme.textSecondary}
                  />
                </View>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.selectBtn, { backgroundColor: theme.surface }]}
                disabled={!filterReady}
                onPress={() =>
                  setPicker({
                    title: "通知类型",
                    options: noticeTypeList,
                    selectedValue: noticeTypeValue,
                    onSelect: handleNoticeTypeChange,
                  })
                }
              >
                <ThemedText
                  style={styles.selectLabel}
                  themeColor="textSecondary"
                >
                  通知类型
                </ThemedText>
                <View style={styles.selectValueRow}>
                  <ThemedText style={styles.selectValue} numberOfLines={1}>
                    {filterReady
                      ? (noticeTypeOptions[noticeTypeValue] ?? "全部")
                      : "加载中..."}
                  </ThemedText>
                  <MaterialIcon
                    name="chevron-down"
                    size={16}
                    color={theme.textSecondary}
                  />
                </View>
              </TouchableOpacity>
              <Button
                mode="contained"
                buttonColor={theme.primary}
                textColor="#fff"
                style={styles.queryBtn}
                contentStyle={styles.queryBtnContent}
                loading={listState === "loading"}
                disabled={fetching || !filterReady}
                onPress={handleSearch}
              >
                查询
              </Button>
            </View>

            {/* 列表区 */}
            {listState === "loading" ? (
              <ListSkeleton rows={4} columns={1} />
            ) : listState === "idle" ? (
              <EmptyState icon="bell-outline" text="点击查询开始搜索" />
            ) : listState === "empty" ? (
              <EmptyState icon="bell-off-outline" text="暂无通知" />
            ) : listState === "error" ? (
              <RetryView
                text="加载失败，点击重试"
                onRetry={() => void runQuery(1, "retry")}
              />
            ) : (
              <>
                <FlatList
                  ref={listRef}
                  data={list}
                  keyExtractor={(item) => item.id}
                  renderItem={({ item }) => (
                    <NoticeCard item={item} onPress={() => openDetail(item)} />
                  )}
                  contentContainerStyle={styles.listContent}
                  ListFooterComponent={renderFooter}
                  keyboardShouldPersistTaps="handled"
                  style={styles.list}
                />
                {totalPages > 1 ? (
                  <View style={styles.paginationBar}>
                    <TouchableOpacity
                      style={[
                        styles.pageBtn,
                        { backgroundColor: theme.surface },
                        (page <= 1 || fetching) && styles.pageBtnDisabled,
                      ]}
                      disabled={page <= 1 || fetching}
                      onPress={handlePrev}
                    >
                      <ThemedText style={styles.pageBtnText}>上一页</ThemedText>
                    </TouchableOpacity>
                    <ThemedText
                      style={styles.pageInfo}
                      themeColor="textSecondary"
                    >
                      第 {page} / {totalPages} 页
                    </ThemedText>
                    <TouchableOpacity
                      style={[
                        styles.pageBtn,
                        { backgroundColor: theme.surface },
                        (page >= totalPages || fetching) &&
                          styles.pageBtnDisabled,
                      ]}
                      disabled={page >= totalPages || fetching}
                      onPress={handleNext}
                    >
                      <ThemedText style={styles.pageBtnText}>下一页</ThemedText>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </>
            )}
          </>
        )}
      </GradientScreen>

      {/* 下拉选择弹窗 */}
      {picker ? (
        <Modal
          visible
          transparent
          animationType="fade"
          onRequestClose={() => setPicker(null)}
        >
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setPicker(null)}
          >
            <View
              style={[styles.modalContent, { backgroundColor: theme.surface }]}
            >
              <Text style={[styles.modalTitle, { color: theme.text }]}>
                {picker.title}
              </Text>
              <ScrollView style={{ maxHeight: 320 }}>
                {picker.options.map((opt) => {
                  const sel = opt.value === picker.selectedValue;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      style={[
                        styles.pickerItem,
                        sel && { backgroundColor: theme.backgroundSelected },
                      ]}
                      onPress={() => {
                        picker.onSelect(opt.value);
                        setPicker(null);
                      }}
                    >
                      <Text
                        style={[
                          styles.pickerText,
                          {
                            color: theme.text,
                            fontWeight: sel ? "700" : "400",
                          },
                        ]}
                      >
                        {opt.text}
                      </Text>
                      {sel ? (
                        <MaterialIcon name="check" size={18} color="#47a5fd" />
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          </TouchableOpacity>
        </Modal>
      ) : null}

      {/* 通知详情弹窗 */}
      <Modal
        visible={!!detail}
        transparent
        animationType="fade"
        onRequestClose={closeDetail}
      >
        <View style={styles.detailOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={closeDetail}
          />
          <View
            style={[styles.detailContent, { backgroundColor: theme.surface }]}
          >
            <View style={styles.detailHeader}>
              <Text
                style={[styles.detailTitle, { color: theme.text }]}
                numberOfLines={2}
              >
                {detail?.title}
              </Text>
              <TouchableOpacity
                onPress={closeDetail}
                hitSlop={8}
                style={styles.detailClose}
              >
                <MaterialIcon
                  name="close"
                  size={20}
                  color={theme.textSecondary}
                />
                <Text
                  style={[
                    styles.detailCloseText,
                    { color: theme.textSecondary },
                  ]}
                >
                  关闭
                </Text>
              </TouchableOpacity>
            </View>
            <ThemedText style={styles.detailDate} themeColor="textSecondary">
              {detail?.releaseDate}
            </ThemedText>
            <View style={styles.detailMetaRow}>
              <ThemedText style={styles.detailMeta} themeColor="textSecondary">
                {detail?.dataXnxq ?? "—"}
              </ThemedText>
              <Text
                style={[
                  styles.detailType,
                  { color: getColorFromName(detail?.noticeTypeName ?? "通知") },
                ]}
              >
                {detail?.noticeTypeName ?? "通知"}
              </Text>
            </View>
            <ScrollView style={styles.detailBody}>
              <Text style={[styles.detailContentText, { color: theme.text }]}>
                {stripHtml(detail?.content) || "暂无内容"}
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  filterArea: {
    paddingTop: 4,
    gap: 8,
    paddingBottom: 8,
  },
  selectBtn: {
    marginHorizontal: 12,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  selectLabel: { fontSize: 13 },
  selectValueRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  selectValue: { fontSize: 13, fontWeight: "600" },
  queryBtn: {
    marginHorizontal: 12,
    borderRadius: 12,
  },
  queryBtnContent: {
    paddingVertical: 4,
  },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  card: {
    borderRadius: 12,
    padding: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  cardTitle: { fontSize: 15, fontWeight: "600", marginBottom: 6 },
  cardDate: { fontSize: 12, marginBottom: 8 },
  cardMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  readRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  readDot: { width: 8, height: 8, borderRadius: 4 },
  readText: { fontSize: 12 },
  cardType: { fontSize: 12, fontStyle: "italic", maxWidth: "60%" },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
  },
  footerText: { fontSize: 12 },
  paginationBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  pageBtn: {
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    opacity: 1,
  },
  pageBtnDisabled: { opacity: 0.4 },
  pageBtnText: { fontSize: 13, fontWeight: "600" },
  pageInfo: { fontSize: 13 },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: 40,
  },
  modalContent: { borderRadius: 12, padding: 20 },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 16,
  },
  pickerItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  pickerText: { fontSize: 16 },
  detailOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  detailContent: {
    borderRadius: 16,
    overflow: "hidden",
    maxHeight: "80%",
    padding: 16,
  },
  detailHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  detailTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: "700",
    lineHeight: 24,
    marginRight: 8,
  },
  detailClose: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    padding: 4,
  },
  detailCloseText: { fontSize: 12 },
  detailDate: { fontSize: 12, marginBottom: 6 },
  detailMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  detailMeta: { fontSize: 13 },
  detailType: { fontSize: 13, fontStyle: "italic" },
  detailBody: { flexGrow: 0 },
  detailContentText: { fontSize: 14, lineHeight: 22 },
});

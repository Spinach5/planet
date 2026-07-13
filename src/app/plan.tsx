import { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Modal, ActivityIndicator, SafeAreaView } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, Stack } from 'expo-router';
import { MaterialIcon } from '@/components/base/MaterialIcon';
import { ThemedText } from '@/components/themed/ThemedText';
import { ThemedView } from '@/components/themed/ThemedView';
import { useTheme } from '@/hooks/use-theme';
import { getTrainPlan, getCourseProperty } from '@/service/hubt';
import userManager from '@/service/userInfo';
import { useToast } from '@/utils/toast';
import type { TrainPlanCourse } from '@/service/hubt/trainPlan';

const GRADE_OPTIONS = ['大一', '大二', '大三', '大四'];
const SEMESTER_OPTIONS = ['1', '2'];

function getHashCode(str: string): number {
  let hash = 0;
  for (const ch of str) {
    hash = (hash << 5) - hash + ch.charCodeAt(0);
    hash |= 0;
  }
  return Math.abs(hash);
}

function getColorFromName(name: string): string {
  const hue = getHashCode(name) % 360;
  return `hsl(${String(hue)}, 70%, 55%)`;
}

function FilterBar({
  selectedGrade,
  selectedSemester,
  onGradeChange,
  onSemesterChange,
  onSearch,
  theme,
}: {
  selectedGrade: number;
  selectedSemester: number;
  onGradeChange: (value: number) => void;
  onSemesterChange: (value: number) => void;
  onSearch: () => void;
  theme: ReturnType<typeof useTheme>;
}) {
  const [showGradePicker, setShowGradePicker] = useState(false);
  const [showSemesterPicker, setShowSemesterPicker] = useState(false);

  return (
    <View style={styles.filterBar}>
      <TouchableOpacity
        style={[styles.filterItem, { backgroundColor: theme.surface }]}
        onPress={() => setShowGradePicker(true)}
      >
        <ThemedText style={styles.filterLabel}>年级</ThemedText>
        <View style={styles.filterValue}>
          <ThemedText>{GRADE_OPTIONS[selectedGrade] || '请选择'}</ThemedText>
          <MaterialIcon name="chevron-down" size={16} color={theme.textSecondary} />
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.filterItem, { backgroundColor: theme.surface }]}
        onPress={() => setShowSemesterPicker(true)}
      >
        <ThemedText style={styles.filterLabel}>学期</ThemedText>
        <View style={styles.filterValue}>
          <ThemedText>第{SEMESTER_OPTIONS[selectedSemester]}学期</ThemedText>
          <MaterialIcon name="chevron-down" size={16} color={theme.textSecondary} />
        </View>
      </TouchableOpacity>

      <TouchableOpacity style={styles.searchBtn} onPress={onSearch}>
        <MaterialIcon name="search" size={20} color="#fff" />
        <Text style={styles.searchText}>查询</Text>
      </TouchableOpacity>

      <Modal visible={showGradePicker} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setShowGradePicker(false)} />
          <View style={[styles.modalContent, { backgroundColor: theme.surface }]}>
            <Text style={styles.modalTitle}>选择年级</Text>
            <ScrollView style={styles.modalBody}>
              {GRADE_OPTIONS.map((option, idx) => (
                <TouchableOpacity
                  key={option}
                  style={[
                    styles.pickerOption,
                    selectedGrade === idx && { backgroundColor: theme.primaryContainer },
                  ]}
                  onPress={() => {
                    onGradeChange(idx);
                    setShowGradePicker(false);
                  }}
                >
                  <ThemedText
                    style={[
                      styles.pickerOptionText,
                      selectedGrade === idx && { color: theme.primary, fontWeight: '700' },
                    ]}
                  >
                    {option}
                  </ThemedText>
                  {selectedGrade === idx && (
                    <MaterialIcon name="check" size={20} color={theme.primary} />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={showSemesterPicker} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalBackdrop} onPress={() => setShowSemesterPicker(false)} />
          <View style={[styles.modalContent, { backgroundColor: theme.surface }]}>
            <Text style={styles.modalTitle}>选择学期</Text>
            <ScrollView style={styles.modalBody}>
              {SEMESTER_OPTIONS.map((option, idx) => (
                <TouchableOpacity
                  key={option}
                  style={[
                    styles.pickerOption,
                    selectedSemester === idx && { backgroundColor: theme.primaryContainer },
                  ]}
                  onPress={() => {
                    onSemesterChange(idx);
                    setShowSemesterPicker(false);
                  }}
                >
                  <ThemedText
                    style={[
                      styles.pickerOptionText,
                      selectedSemester === idx && { color: theme.primary, fontWeight: '700' },
                    ]}
                  >
                    第{option}学期
                  </ThemedText>
                  {selectedSemester === idx && (
                    <MaterialIcon name="check" size={20} color={theme.primary} />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function CourseCard({
  course,
  propertyMap,
  onClick,
  theme,
}: {
  course: TrainPlanCourse;
  propertyMap: Record<string, string>;
  onClick: (course: TrainPlanCourse) => void;
  theme: ReturnType<typeof useTheme>;
}) {
  const propertyName = propertyMap[course.kcxz] || course.kcxz || '未知';
  const propertyColor = getColorFromName(propertyName);

  return (
    <TouchableOpacity
      style={[styles.courseCard, { backgroundColor: theme.surface }]}
      onPress={() => onClick(course)}
      activeOpacity={0.7}
    >
      <View style={styles.courseCardLeft}>
        <Text style={[styles.courseName, { color: theme.text }]}>{course.kcmc}</Text>
        <Text style={[styles.courseInfo, { color: theme.textSecondary }]}>学分：{course.xf}</Text>
        <Text style={[styles.courseInfo, { color: theme.textSecondary }]}>学时：{course.zongxs}</Text>
      </View>
      <Text style={[styles.courseProperty, { color: propertyColor }]}>
        {propertyName}
      </Text>
    </TouchableOpacity>
  );
}

function DetailModal({
  course,
  propertyMap,
  onClose,
  theme,
}: {
  course: TrainPlanCourse | null;
  propertyMap: Record<string, string>;
  onClose: () => void;
  theme: ReturnType<typeof useTheme>;
}) {
  if (!course) return null;

  const propertyName = propertyMap[course.kcxz] || course.kcxz || '未知';
  const propertyColor = getColorFromName(propertyName);

  const details = [
    { label: '课程编号', value: course.kcbh || '-' },
    { label: '课程性质', value: propertyName, color: propertyColor },
    { label: '学分', value: course.xf || '-' },
    { label: '总学时', value: course.zongxs || '-' },
    { label: '开课学院', value: course.kkyxmc || '-' },
    { label: '是否必修', value: course.sfbx || '-' },
    { label: '是否实践环节', value: course.sfsjhj === '1' ? '是' : course.sfsjhj === '0' ? '否' : '-' },
  ];

  if (course.sjzs) {
    details.push({ label: '实践周数', value: `${course.sjzs} 周` });
  }

  return (
    <Modal visible={!!course} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <TouchableOpacity style={styles.modalBackdrop} onPress={onClose} />
        <View style={[styles.detailModalContent, { backgroundColor: theme.surface }]}>
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>{course.kcmc}</Text>
            <TouchableOpacity style={styles.modalCloseBtn} onPress={onClose}>
              <MaterialIcon name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.modalBody}>
            {details.map((d) => (
              <View key={d.label} style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>{d.label}</Text>
                <Text style={[styles.detailValue, { color: d.color || theme.text }]}>{d.value}</Text>
              </View>
            ))}
          </ScrollView>
          <TouchableOpacity
            style={[styles.modalConfirmBtn, { backgroundColor: '#47a5fd' }]}
            onPress={onClose}
          >
            <Text style={styles.modalConfirmText}>关闭</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

export default function PlanScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const [selectedGrade, setSelectedGrade] = useState(0);
  const [selectedSemester, setSelectedSemester] = useState(0);
  const [courses, setCourses] = useState<TrainPlanCourse[]>([]);
  const [propertyMap, setPropertyMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [initReady, setInitReady] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(userManager.checkLogin());
  const [initError, setInitError] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState<TrainPlanCourse | null>(null);

  const isDark = theme.background === '#000000';
  const gradientColors: [string, ...string[]] = isDark
    ? ['rgb(26,29,46)', 'rgb(35,39,64)', 'rgb(26,29,46)']
    : ['#47a5fd', '#cce5ff', '#f2f5f9'];

  useEffect(() => {
    const loggedIn = userManager.checkLogin();
    setIsLoggedIn(loggedIn);
  }, []);

  useEffect(() => {
    if (isLoggedIn !== true) return;

    const init = async () => {
      try {
        const properties = await getCourseProperty();
        const reversedMap: Record<string, string> = {};
        Object.entries(properties).forEach(([name, code]) => {
          reversedMap[code] = name;
        });
        setPropertyMap(reversedMap);
        setInitReady(true);
      } catch {
        setInitError(true);
        showToast({ message: '初始化失败', type: 'error' });
      }
    };
    void init();
  }, [isLoggedIn, showToast]);

  const fetchCourses = useCallback(async () => {
    if (!initReady) return;

    const grade = String(selectedGrade + 1);
    const kkxq = String(selectedSemester + 1);

    setLoading(true);
    try {
      const data = await getTrainPlan(grade, kkxq);
      setCourses(data || []);
    } catch {
      showToast({ message: '查询失败', type: 'error' });
    } finally {
      setLoading(false);
    }
  }, [initReady, selectedGrade, selectedSemester, showToast]);

  const handleSearch = useCallback(() => {
    setHasSearched(true);
    fetchCourses();
  }, [fetchCourses]);

  const handleCardClick = useCallback((course: TrainPlanCourse) => {
    setSelectedCourse(course);
  }, []);

  const handleCloseModal = useCallback(() => {
    setSelectedCourse(null);
  }, []);

  if (!isLoggedIn) {
    return (
      <ThemedView style={styles.container}>
        <LinearGradient colors={gradientColors} locations={[0, 0.28, 1]} style={styles.gradient}>
          <Stack.Screen options={{ headerShown: false }} />
          <SafeAreaView style={[styles.safeArea, { paddingTop: insets.top + 8 }]}>
            <View style={styles.header}>
              <TouchableOpacity onPress={() => router.back()}>
                <MaterialIcon name="arrow-left" size={24} color="#ffffff" />
              </TouchableOpacity>
              <Text style={styles.headerTitle}>培养方案</Text>
            </View>
            <View style={styles.center}>
              <ThemedText style={styles.notLoginText}>请先登录</ThemedText>
            </View>
          </SafeAreaView>
        </LinearGradient>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <LinearGradient colors={gradientColors} locations={[0, 0.28, 1]} style={styles.gradient}>
        <Stack.Screen options={{ headerShown: false }} />
        <SafeAreaView style={[styles.safeArea, { paddingTop: insets.top + 8 }]}>
          <View style={styles.header}>
            <TouchableOpacity onPress={() => router.back()}>
              <MaterialIcon name="arrow-left" size={24} color="#ffffff" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>培养方案</Text>
          </View>

          <ScrollView style={styles.scrollView}>
            <FilterBar
              selectedGrade={selectedGrade}
              selectedSemester={selectedSemester}
              onGradeChange={setSelectedGrade}
              onSemesterChange={setSelectedSemester}
              onSearch={handleSearch}
              theme={theme}
            />

            {initError ? (
              <View style={styles.emptyView}>
                <ThemedText style={styles.emptyText}>初始化失败</ThemedText>
              </View>
            ) : !initReady ? (
              <View style={styles.emptyView}>
                <ActivityIndicator size="large" color="#47a5fd" />
              </View>
            ) : loading ? (
              <View style={styles.emptyView}>
                <ActivityIndicator size="large" color="#47a5fd" />
              </View>
            ) : !hasSearched ? (
              <View style={styles.emptyView}>
                <ThemedText style={styles.emptyText}>请选择学期后点击查询</ThemedText>
              </View>
            ) : courses.length === 0 ? (
              <View style={styles.emptyView}>
                <ThemedText style={styles.emptyText}>暂无课程信息</ThemedText>
              </View>
            ) : (
              <ScrollView style={styles.courseList}>
                {courses.map((course, index) => (
                  <CourseCard
                    key={course.kcbh || `${course.kcmc}-${index}`}
                    course={course}
                    propertyMap={propertyMap}
                    onClick={handleCardClick}
                    theme={theme}
                  />
                ))}
              </ScrollView>
            )}
          </ScrollView>
        </SafeAreaView>

        <DetailModal
          course={selectedCourse}
          propertyMap={propertyMap}
          onClose={handleCloseModal}
          theme={theme}
        />
      </LinearGradient>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  gradient: { flex: 1 },
  safeArea: { flex: 1 },
  scrollView: { flex: 1, paddingHorizontal: 8 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    marginBottom: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#ffffff',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  notLoginText: {
    fontSize: 16,
    color: '#999',
  },
  filterBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 8,
    marginBottom: 16,
    alignItems: 'center',
  },
  filterItem: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  filterLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  filterValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  searchBtn: {
    backgroundColor: '#47a5fd',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  searchText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  modalContent: {
    borderRadius: 16,
    overflow: 'hidden',
    maxHeight: '60%',
    width: '100%',
  },
  modalTitle: {
    textAlign: 'center',
    padding: 16,
    fontSize: 18,
    fontWeight: '700',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#eee',
  },
  modalBody: { maxHeight: 300 },
  pickerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#f0f0f0',
  },
  pickerOptionText: { fontSize: 16 },
  courseCard: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  courseCardLeft: { flex: 1 },
  courseName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  courseInfo: {
    fontSize: 12,
    marginBottom: 2,
  },
  courseProperty: {
    fontSize: 14,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  emptyView: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 14,
    color: '#999',
  },
  courseList: {
    paddingHorizontal: 8,
    paddingBottom: 20,
  },
  detailModalContent: {
    borderRadius: 16,
    overflow: 'hidden',
    maxHeight: '80%',
    width: '100%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#eee',
  },
  modalCloseBtn: {
    padding: 8,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#f0f0f0',
  },
  detailLabel: {
    fontSize: 14,
    width: 80,
    flexShrink: 0,
  },
  detailValue: {
    fontSize: 14,
    flex: 1,
    textAlign: 'right',
  },
  modalConfirmBtn: {
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  modalConfirmText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
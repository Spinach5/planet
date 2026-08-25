/**
 * 服务门面层（L2）— 统一导出。
 * 页面导入路径保持不变（见各页面 import），门面内部走可配置请求引擎。
 */
export { getAllSchedule } from "./CourseService";
export { getExamInfo } from "./ExamService";
export { getScores, getCourseScores } from "./ScoreService";
export type { ScoresData, CourseScoreItem } from "./ScoreService";
export type { ExamResult, ExamItem } from "./ExamService";
export { login, AuthService } from "./AuthService";
export type { LoginResult } from "./AuthService";
export {
  getTeachBuilding,
  getTeachBuildingCategory,
  getEmptyClassRoom,
} from "./EmptyRoomService";
export type { EmptyRoomItem } from "./EmptyRoomService";
export { getStuInfo, getXhid } from "./StuInfoService";
export type { CleanStuInfo } from "./StuInfoService";

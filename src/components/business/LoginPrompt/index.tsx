import { MaterialIcon, type IconName } from "@/components/base/MaterialIcon";
import { ThemedText } from "@/components/themed/ThemedText";
import { useTheme } from "@/hooks/use-theme";
import { View, type ViewStyle } from "react-native";
import { st } from "./index.style";

interface LoginPromptProps {
  /** 图标（默认与考试界面一致） */
  icon?: IconName;
  /** 文案（默认"请先登录"） */
  text?: string;
  /** 距内容区顶部的间距（默认 80，与考试界面一致） */
  topPadding?: number;
  /** Container style */
  style?: ViewStyle;
}

/**
 * 未登录提示：上方图标，下方文字（样式与考试界面保持一致）。
 */
export function LoginPrompt({
  icon = "account-alert",
  text = "请先登录",
  topPadding = 80,
  style,
}: LoginPromptProps) {
  const theme = useTheme();
  return (
    <View style={[st.container, { paddingTop: topPadding }, style]}>
      <MaterialIcon name={icon} size={48} color={theme.textSecondary} />
      <ThemedText style={st.text} themeColor="textSecondary">
        {text}
      </ThemedText>
    </View>
  );
}

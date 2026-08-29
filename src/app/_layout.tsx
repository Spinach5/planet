import { Colors } from "@/constants/theme";
import {
    ThemeSettingsProvider,
    useAppColorScheme,
} from "@/hooks/use-theme-settings";
import { restoreActiveSource } from "@/service/adapter/config/bootstrap";
import { recordInstalledSignature } from "@/service/update/signing";
import { runtimeLogger } from "@/utils/runtimeLogger";
import { ToastProvider } from "@/utils/toast";
import { Stack } from "expo-router";
import { useEffect } from "react";
import { MD3DarkTheme, MD3LightTheme, PaperProvider } from "react-native-paper";

// Log app startup
runtimeLogger.info("App", "应用启动");

/** Custom Material Design 3 theme based on our brand colors */
const customLightTheme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: Colors.light.primary,
    primaryContainer: Colors.light.primaryContainer,
    onPrimary: Colors.light.onPrimary,
    onPrimaryContainer: Colors.light.onPrimaryContainer,
    secondary: Colors.light.secondary,
    error: Colors.light.error,
    background: Colors.light.background,
    surface: Colors.light.surface,
    surfaceVariant: Colors.light.surfaceVariant,
    onSurface: Colors.light.onSurface,
    onSurfaceVariant: Colors.light.onSurfaceVariant,
    outline: Colors.light.outline,
    outlineVariant: Colors.light.outlineVariant,
  },
};

const customDarkTheme = {
  ...MD3DarkTheme,
  colors: {
    ...MD3DarkTheme.colors,
    primary: Colors.dark.primary,
    primaryContainer: Colors.dark.primaryContainer,
    onPrimary: Colors.dark.onPrimary,
    onPrimaryContainer: Colors.dark.onPrimaryContainer,
    secondary: Colors.dark.secondary,
    error: Colors.dark.error,
    background: Colors.dark.background,
    surface: Colors.dark.surface,
    surfaceVariant: Colors.dark.surfaceVariant,
    onSurface: Colors.dark.onSurface,
    onSurfaceVariant: Colors.dark.onSurfaceVariant,
    outline: Colors.dark.outline,
    outlineVariant: Colors.dark.outlineVariant,
  },
};

function AppContent() {
  const colorScheme = useAppColorScheme();
  const isDark = colorScheme === "dark";

  // 首次启动记录已安装 app 签名（存量用户兼容，供更新签名校验降级使用）
  // 并恢复上次激活的配置源（fire-and-forget，不阻塞首屏）
  useEffect(() => {
    void recordInstalledSignature();
    void restoreActiveSource();
  }, []);

  return (
    <PaperProvider theme={isDark ? customDarkTheme : customLightTheme}>
      <ToastProvider>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="login"
            options={{
              // 全屏卡片 + 底部滑入动画。不能用 presentation: "modal"：
              // iOS pageSheet 半屏；Android modal 窗口高度按内容包裹（wrap
              // content），flex:1 拿不到父高度，页面会缩成内容高度。
              animation: "slide_from_bottom",
            }}
          />
          {/* 课表离线管理（Specs §7.2-7.4）：自绘 PageHeader，headerShown 沿用全局 false */}
          <Stack.Screen name="course/manage" />
          <Stack.Screen name="course/course-edit" />
          <Stack.Screen name="course/wizard" />
        </Stack>
      </ToastProvider>
    </PaperProvider>
  );
}

export default function RootLayout() {
  return (
    <ThemeSettingsProvider>
      <AppContent />
    </ThemeSettingsProvider>
  );
}

import { CAPTCHA_BASE } from "@/config/api";
import {
    handleCaptchaBridgeMessage,
    setCaptchaBridge,
    setCaptchaBridgeReady,
} from "@/service/captcha/captchaFetch";
import { useEffect, useRef } from "react";
import { Platform, StyleSheet } from "react-native";
import WebView, { type WebViewMessageEvent } from "react-native-webview";

const HOST_HTML =
  "<!DOCTYPE html><html><head><meta charset='utf-8' /></head><body></body></html>";

/**
 * 隐藏 WebView 宿主：为验证码请求提供浏览器 TLS 指纹的网络栈
 * （RN fetch 的 OkHttp 指纹会被超星 WAF 在握手阶段拒绝）。
 * 仅原生平台渲染；需在使用验证码的页面挂载（当前为 login）。
 * 见 src/service/captcha/captchaFetch.ts。
 */
export function CaptchaWebViewHost() {
  const webViewRef = useRef<WebView>(null);
  const enabled = Platform.OS !== "web";

  useEffect(() => {
    if (!enabled) return;
    setCaptchaBridge((script) => {
      webViewRef.current?.injectJavaScript(script);
    });
    return () => {
      setCaptchaBridge(null);
    };
  }, [enabled]);

  if (!enabled) return null;

  const onMessage = (event: WebViewMessageEvent) => {
    handleCaptchaBridgeMessage(event.nativeEvent.data);
  };

  return (
    <WebView
      ref={webViewRef}
      source={{ html: HOST_HTML, baseUrl: CAPTCHA_BASE }}
      originWhitelist={["*"]}
      javaScriptEnabled
      domStorageEnabled
      onMessage={onMessage}
      onLoadEnd={() => setCaptchaBridgeReady(true)}
      pointerEvents="none"
      collapsable={false}
      style={styles.hidden}
    />
  );
}

const styles = StyleSheet.create({
  hidden: {
    position: "absolute",
    width: 1,
    height: 1,
    left: -9999,
    top: -9999,
    opacity: 0,
  },
});

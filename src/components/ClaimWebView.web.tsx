/**
 * Browser: parent JS cannot inject into cross-origin iframes (unlike native WebView).
 * We still expose injectJavaScript/reload so the shared WebViewRunnerScreen runs; prefill script
 * only executes when the embedded document is same-origin to the iframe (rare for claim URLs).
 */
import {
  createElement,
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import { View, type ViewStyle } from "react-native";
import type { WebViewProps } from "react-native-webview";
import { logWarn } from "../lib/runtimeLogger";

export type ClaimWebViewHandle = {
  injectJavaScript: (script: string) => void;
  reload: () => void;
  goBack: () => void;
  goForward: () => void;
  stopLoading: () => void;
};

function installMessageBridge(win: Window | null | undefined): void {
  if (!win) return;
  try {
    const target = win as Window & {
      ReactNativeWebView?: { postMessage: (data: string) => void };
      __CLAIMLY_WEB_BRIDGE__?: boolean;
    };
    if (target.__CLAIMLY_WEB_BRIDGE__) return;
    target.ReactNativeWebView = {
      postMessage: (data: string) => {
        try {
          win.parent?.postMessage(data, "*");
        } catch {
          // Ignore bridge failures.
        }
      },
    };
    target.__CLAIMLY_WEB_BRIDGE__ = true;
  } catch (e) {
    logWarn("[ClaimWebView.web] bridge install blocked", e);
  }
}

function injectScriptIntoFrame(win: Window | null | undefined, script: string): boolean {
  if (!win || !script?.trim()) return false;
  try {
    const doc = win.document;
    if (!doc) return false;

    const target = doc.head || doc.documentElement || doc.body;
    if (!target) return false;

    const el = doc.createElement("script");
    el.type = "text/javascript";
    el.text = script;
    target.appendChild(el);
    target.removeChild(el);
    return true;
  } catch (e) {
    logWarn("[ClaimWebView.web] script tag injection blocked", e);
    return false;
  }
}

function tryInjectInFrame(win: Window | null | undefined, script: string): void {
  if (!win || !script?.trim()) return;
  if (injectScriptIntoFrame(win, script)) return;

  try {
    const w = win as Window & { eval?: (s: string) => unknown };
    if (typeof w.eval === "function") {
      w.eval(script);
    }
  } catch (e) {
    logWarn("[ClaimWebView.web] injectJavaScript blocked", e);
  }
}

const ClaimWebView = forwardRef<ClaimWebViewHandle, WebViewProps>(
  function ClaimWebView(props, ref) {
    const {
      source,
      style,
      onLoadEnd,
      onLoadStart,
      onMessage,
      onNavigationStateChange,
      injectedJavaScriptBeforeContentLoaded,
    } = props;

    const uri =
      typeof source === "object" && source && "uri" in source
        ? String(source.uri || "").trim()
        : "";
    const iframeRef = useRef<HTMLIFrameElement | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        injectJavaScript: (script: string) => {
          tryInjectInFrame(iframeRef.current?.contentWindow ?? null, script);
        },
        reload: () => {
          try {
            iframeRef.current?.contentWindow?.location.reload();
          } catch {
            /* cross-origin */
          }
        },
        goBack: () => {},
        goForward: () => {},
        stopLoading: () => {},
      }),
      [],
    );

    const emitNav = useCallback(
      (url: string, loadingFlag: boolean) => {
        const base = {
          url,
          loading: loadingFlag,
          title: "",
          canGoBack: false,
          canGoForward: false,
          lockIdentifier: 0,
          navigationType: "other" as const,
        };
        onNavigationStateChange?.({ nativeEvent: base } as any);
      },
      [onNavigationStateChange],
    );

    useEffect(() => {
      if (!uri) return;
      onLoadStart?.({
        nativeEvent: {
          url: uri,
          loading: true,
          title: "",
          canGoBack: false,
          canGoForward: false,
          lockIdentifier: 0,
          navigationType: "other",
        },
      } as any);
    }, [onLoadStart, uri]);

    const handleIframeLoad = useCallback(() => {
      const frameWindow = iframeRef.current?.contentWindow ?? null;
      installMessageBridge(frameWindow);

      let urlGuess = uri;
      try {
        const liveUrl = String(frameWindow?.location?.href || "").trim();
        if (liveUrl) urlGuess = liveUrl;
      } catch {
        // Keep the requested URL when the iframe is not readable.
      }
      if (injectedJavaScriptBeforeContentLoaded?.trim()) {
        tryInjectInFrame(frameWindow, injectedJavaScriptBeforeContentLoaded);
      }
      onLoadEnd?.({
        nativeEvent: {
          url: urlGuess,
          loading: false,
          title: "",
          canGoBack: false,
          canGoForward: false,
          lockIdentifier: 0,
        },
      } as any);
      emitNav(urlGuess, false);
    }, [emitNav, injectedJavaScriptBeforeContentLoaded, onLoadEnd, uri]);

    useEffect(() => {
      const handler = (event: MessageEvent) => {
        if (event.source !== iframeRef.current?.contentWindow) return;
        const data = typeof event.data === "string" ? event.data : JSON.stringify(event.data);
        onMessage?.({
          nativeEvent: {
            data,
            url: uri,
            loading: false,
            title: "",
            canGoBack: false,
            canGoForward: false,
            lockIdentifier: 0,
          },
        } as any);
      };
      window.addEventListener("message", handler);
      return () => window.removeEventListener("message", handler);
    }, [onMessage, uri]);

    const flatStyle = Array.isArray(style) ? Object.assign({}, ...style) : style;
    const { width, height, flex, minHeight, ...restStyle } = (flatStyle || {}) as ViewStyle;

    return (
      <View
        style={[
          { flex: flex ?? 1, minHeight: minHeight ?? 0, minWidth: 0, width, height },
          restStyle,
        ]}
      >
        {uri
          ? createElement("iframe", {
              ref: (n: HTMLIFrameElement | null) => {
                iframeRef.current = n;
              },
              key: uri,
              src: uri,
              title: "Claim form",
              style: {
                width: "100%",
                height: "100%",
                minHeight: typeof minHeight === "number" ? minHeight : 280,
                minWidth: 0,
                border: "none",
                display: "block",
                flex: 1,
              },
              onLoad: handleIframeLoad,
              allow: "clipboard-read; clipboard-write",
            })
          : null}
      </View>
    );
  },
);

export default ClaimWebView;

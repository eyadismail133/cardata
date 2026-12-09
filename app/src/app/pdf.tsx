import { File } from 'expo-file-system';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState, type ComponentType, type Ref } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { WebView as RNWebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';

import { s } from '../components/ui';
import { ensurePdfViewer } from '../lib/pdfviewer';
import { colors } from '../lib/theme';

type Handle = { injectJavaScript(js: string): void };
const WebView = RNWebView as unknown as ComponentType<WebViewProps & { ref?: Ref<Handle> }>;

/** In-app PDF viewer (bundled pdf.js) with pinch-zoom; works offline. */
export default function PdfScreen() {
  // pages: show only these pages (comma list); page: open at this page
  const { uri, title, pages: only, page } = useLocalSearchParams<{ uri: string; title: string; pages?: string; page?: string }>();
  const web = useRef<Handle>(null);
  const [pages, setPages] = useState<number | null>(null);
  const [triedBase64, setTriedBase64] = useState(false);

  const viewer = useMemo(() => (Platform.OS === 'web' ? '' : ensurePdfViewer()), []);
  const src = `${viewer}?file=${encodeURIComponent(uri)}${only ? `&pages=${only}` : ''}${page ? `&page=${page}` : ''}`;

  const onMessage = async (e: WebViewMessageEvent) => {
    const m = JSON.parse(e.nativeEvent.data) as { type: string; count?: number };
    if (m.type === 'pages') setPages(m.count ?? null);
    if (m.type === 'error' && !triedBase64 && !pages) {
      // file:// access blocked on some WebViews: hand the bytes over instead
      setTriedBase64(true);
      const b64 = await new File(uri).base64();
      web.current?.injectJavaScript(`document.getElementById('msg').textContent='Loading…';window.openPdfBase64(${JSON.stringify(b64)});true;`);
    }
  };

  const external = () => File.preview(new File(uri)).catch(() => undefined);

  return (
    <View style={s.screen}>
      <Stack.Screen
        options={{
          title: title || 'PDF',
          headerRight: () => (
            <Pressable onPress={external} hitSlop={10}>
              <Text style={{ color: colors.accent, fontWeight: '700' }}>Other app</Text>
            </Pressable>
          ),
        }}
      />
      {pages ? <Text style={{ color: colors.muted, paddingHorizontal: 12, paddingVertical: 4 }}>{pages} page{pages === 1 ? '' : 's'} · pinch to zoom · saved offline</Text> : null}
      {Platform.OS !== 'web' && (
        <WebView
          ref={web}
          source={{ uri: src }}
          originWhitelist={['*']}
          allowFileAccess
          allowFileAccessFromFileURLs
          allowUniversalAccessFromFileURLs
          javaScriptEnabled
          setBuiltInZoomControls
          setDisplayZoomControls={false}
          onMessage={onMessage}
          style={{ flex: 1, backgroundColor: '#2b2f36' }}
        />
      )}
    </View>
  );
}

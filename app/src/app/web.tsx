import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState, type ComponentType, type Ref } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, Text, View } from 'react-native';
import { WebView as RNWebView, type WebViewMessageEvent, type WebViewNavigation, type WebViewProps } from 'react-native-webview';

import { SaveSheet } from '../components/SaveSheet';
import { s } from '../components/ui';
import type { DocCategory } from '../lib/db';
import { downloadToLibrary, getOrDownloadPdf, kindOf, savePageSnapshot } from '../lib/library';
import { colors, space } from '../lib/theme';

type WebViewHandle = { goBack(): void; goForward(): void; reload(): void; injectJavaScript(js: string): void };
// The package types WebView as a plain function component; it does forward a ref with these methods.
const WebView = RNWebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebViewHandle> }>;

// Runs inside the page: inlines images + styles so the saved copy works offline.
const SNAPSHOT_JS = `(async function(){try{
  const toData = (blob) => new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
  for (const im of Array.from(document.images)) {
    try { const b = await (await fetch(im.currentSrc || im.src)).blob(); im.setAttribute('src', await toData(b)); im.removeAttribute('srcset'); im.removeAttribute('loading'); } catch (e) {}
  }
  for (const l of Array.from(document.querySelectorAll('link[rel="stylesheet"]'))) {
    try { const t = await (await fetch(l.href)).text(); const st = document.createElement('style'); st.textContent = t; l.replaceWith(st); } catch (e) {}
  }
  const clone = document.documentElement.cloneNode(true);
  clone.querySelectorAll('script,iframe').forEach((n) => n.remove());
  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'snapshot', title: document.title, html: '<!DOCTYPE html>' + clone.outerHTML }));
} catch (e) { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'error', message: String(e) })); }})(); true;`;

type Pending = { mode: 'file' | 'page'; url: string; title: string };

export default function Browser() {
  const { url, vehicleId } = useLocalSearchParams<{ url: string; vehicleId?: string }>();
  const db = useSQLiteContext();
  const router = useRouter();
  const web = useRef<WebViewHandle>(null);
  const [nav, setNav] = useState<WebViewNavigation | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<Pending | null>(null);
  const [category, setCategory] = useState<{ title: string; category: DocCategory } | null>(null);
  const [saving, setSaving] = useState(false);

  const vid = vehicleId ? Number(vehicleId) : null;
  const current = nav?.url ?? url;

  const isFile = (u: string) => {
    const k = kindOf(u.split('?')[0]);
    return k === 'pdf' || k === 'zip' || k === 'image';
  };

  const askSave = (u: string, title?: string) => {
    if (!vid) return Alert.alert('Open this from a vehicle to save into its library.');
    const name = decodeURIComponent(u.split('?')[0].split('/').filter(Boolean).pop() || 'page');
    setPending({ mode: isFile(u) ? 'file' : 'page', url: u, title: title || name });
  };

  /** PDF links (e.g. wiring diagram sheets): save to this car and open in the in-app viewer. */
  const openPdf = async (u: string) => {
    if (!vid) {
      Alert.alert('Open this from a vehicle so the PDF can be saved to it.');
      return;
    }
    const file = decodeURIComponent(u.split('?')[0].split('/').pop() || 'diagram.pdf').replace(/\.pdf$/i, '');
    const page = (nav?.title ?? '').split(' - ')[0].trim();
    setSaving(true);
    try {
      const doc = await getOrDownloadPdf(db, vid, u, page ? `${page} · ${file}` : file);
      router.push({ pathname: '/pdf', params: { uri: doc.path, title: doc.title } });
    } catch (e) {
      Alert.alert('Download failed', String(e));
    } finally {
      setSaving(false);
    }
  };

  const doSave = async (title: string, cat: DocCategory) => {
    if (!pending || !vid) return;
    const p = pending;
    setPending(null);
    setSaving(true);
    if (p.mode === 'page') {
      setCategory({ title, category: cat });
      web.current?.injectJavaScript(SNAPSHOT_JS);
      return; // finished in onMessage
    }
    try {
      const n = await downloadToLibrary(db, vid, p.url, title, cat);
      Alert.alert('Saved offline', `${n} item${n === 1 ? '' : 's'} added to this car's library.`);
    } catch (e) {
      Alert.alert('Download failed', String(e));
    } finally {
      setSaving(false);
    }
  };

  const onMessage = async (e: WebViewMessageEvent) => {
    const msg = JSON.parse(e.nativeEvent.data) as { type: string; html?: string; title?: string; message?: string };
    if (msg.type === 'snapshot' && vid && category && msg.html) {
      try {
        await savePageSnapshot(db, vid, msg.html, category.title, category.category, current);
        Alert.alert('Saved offline', 'Page saved to this car’s library.');
      } catch (err) {
        Alert.alert('Save failed', String(err));
      }
    } else if (msg.type === 'error') {
      Alert.alert('Save failed', msg.message ?? '');
    }
    setCategory(null);
    setSaving(false);
  };

  if (Platform.OS === 'web') {
    return (
      <View style={[s.screen, s.pad]}>
        <Text style={s.text}>The in-app browser runs on the phone. Link: {url}</Text>
      </View>
    );
  }

  const host = current.replace(/^https?:\/\//, '').split('/')[0];

  return (
    <View style={s.screen}>
      <Stack.Screen options={{ title: nav?.title || host }} />
      <WebView
        ref={web}
        source={{ uri: url }}
        onNavigationStateChange={setNav}
        onLoadStart={() => setLoading(true)}
        onLoadEnd={() => setLoading(false)}
        onMessage={onMessage}
        onShouldStartLoadWithRequest={(req: { url: string }) => {
          if (isFile(req.url) && req.url !== url) {
            if (kindOf(req.url.split('?')[0]) === 'pdf') openPdf(req.url);
            else askSave(req.url);
            return false;
          }
          return true;
        }}
        setSupportMultipleWindows={false}
        setBuiltInZoomControls
        setDisplayZoomControls={false}
        javaScriptEnabled
        domStorageEnabled
        style={{ flex: 1 }}
      />
      {(loading || saving) && (
        <View style={{ position: 'absolute', top: 8, right: 8 }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      )}
      <View
        style={{
          flexDirection: 'row', backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border,
          paddingVertical: space.sm, justifyContent: 'space-around',
        }}
      >
        <BarBtn label="‹ Back" disabled={!nav?.canGoBack} onPress={() => web.current?.goBack()} />
        <BarBtn label="Fwd ›" disabled={!nav?.canGoForward} onPress={() => web.current?.goForward()} />
        <BarBtn label="Reload" onPress={() => web.current?.reload()} />
        <BarBtn label="Chrome" onPress={() => Linking.openURL(current)} />
        <BarBtn label="⬇ Save" accent disabled={!vid || saving} onPress={() => askSave(current, nav?.title)} />
      </View>
      <SaveSheet
        visible={!!pending}
        heading={pending?.mode === 'file' ? 'Download file to this car' : 'Save this page offline'}
        defaultTitle={pending?.title ?? ''}
        onCancel={() => setPending(null)}
        onSave={doSave}
      />
    </View>
  );
}

function BarBtn({ label, onPress, disabled, accent }: { label: string; onPress: () => void; disabled?: boolean; accent?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={{ padding: space.sm, opacity: disabled ? 0.35 : 1 }}>
      <Text style={{ color: accent ? colors.accent : colors.text, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

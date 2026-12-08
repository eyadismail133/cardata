import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';

import { Tree } from '../components/Tree';
import { Button, Empty, Loading, s } from '../components/ui';
import { downloadToLibrary, getOrDownloadPdf } from '../lib/library';
import { space } from '../lib/theme';
import { jdmList, jdmModelUrl, type TreeNode } from '../lib/wiring';

/** Native browser for JDM FSM folders; manuals open inside the app. */
export default function JdmScreen() {
  const p = useLocalSearchParams<{ url?: string; title?: string; make?: string; model?: string; year?: string; vehicleId?: string; engine?: string }>();
  const router = useRouter();
  const db = useSQLiteContext();
  const year = p.year ? Number(p.year) : undefined;
  const [items, setItems] = useState<TreeNode[] | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      let url = p.url;
      if (!url) {
        const r = await jdmModelUrl(p.make!, p.model!);
        url = r.url;
        if (!r.exact) setNote(`“${p.model}” has no folder of its own — showing all ${p.make} models.`);
      }
      const list = await jdmList(url, year);
      if (alive) setItems(list);
    })().catch((e) => alive && setError(String(e?.message ?? e)));
    return () => {
      alive = false;
    };
  }, [p.url, p.make, p.model, year]);

  const open = async (n: TreeNode) => {
    const common = { year: p.year ?? '', vehicleId: p.vehicleId ?? '', engine: p.engine ?? '' };
    if (n.kind === 'folder') router.push({ pathname: '/jdm', params: { url: n.url!, title: n.title, ...common } });
    else if (n.kind === 'pdf') {
      if (!p.vehicleId) return;
      setBusy(true);
      try {
        const doc = await getOrDownloadPdf(db, Number(p.vehicleId), n.url!, n.title.replace(/\.pdf$/i, ''));
        router.push({ pathname: '/pdf', params: { uri: doc.path, title: doc.title } });
      } catch (e) {
        Alert.alert('Download failed', String(e));
      } finally {
        setBusy(false);
      }
    } else if (n.kind === 'web' && /site\/index\.html$/.test(n.url ?? '')) {
      // wiring manual published as a small site: read it natively
      router.push({ pathname: '/ewd', params: { url: n.url!, title: p.title ?? n.title, vehicleId: p.vehicleId ?? '', engine: p.engine ?? '' } });
    } else if (n.kind === 'web') {
      router.push({ pathname: '/web', params: { url: n.url!, vehicleId: p.vehicleId ?? '' } });
    } else {
      // ZIP / image manuals: keep them on the phone and open them from the car's library
      if (!p.vehicleId) return;
      setBusy(true);
      try {
        const count = await downloadToLibrary(db, Number(p.vehicleId), n.url!, n.title, n.note ? 'wiring' : 'manual');
        Alert.alert('Saved on this phone', `${count} item${count === 1 ? '' : 's'} added. Open it from the car’s “Offline library” tab.`);
      } catch (e) {
        Alert.alert('Download failed', String(e));
      } finally {
        setBusy(false);
      }
    }
  };

  return (
    <View style={s.screen}>
      <Stack.Screen options={{ title: p.title ?? `JDM FSM · ${p.model ?? ''}` }} />
      {busy && <Loading />}
      {error ? (
        <View style={s.pad}>
          <Text style={s.text}>JDM FSM: {error}</Text>
          <Button title="Back" variant="secondary" onPress={() => router.back()} />
        </View>
      ) : !items ? (
        <Loading />
      ) : (
        <ScrollView>
          {note ? <Text style={[s.muted, { padding: space.lg }]}>{note}</Text> : null}
          {year ? (
            <Text style={[s.muted, { paddingHorizontal: space.lg, paddingBottom: space.sm }]}>
              Highlighted: covers {year}. Folders with “Wiring Diagram” / EWD are the electrical manuals.
            </Text>
          ) : null}
          {items.length ? <Tree nodes={items} onOpen={open} /> : <Empty text="Empty folder." />}
        </ScrollView>
      )}
    </View>
  );
}

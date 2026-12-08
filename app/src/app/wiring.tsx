import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Tree } from '../components/Tree';
import { Button, Loading, SectionTitle, s } from '../components/ui';
import { colors, space } from '../lib/theme';
import {
  getDiagramPage,
  localImage,
  markSaved,
  storeImage,
  type DiagramPage,
  type TreeNode,
} from '../lib/wiring';

/** Native wiring-diagram page: images shown in-app, saved to the phone automatically. */
export default function WiringPage() {
  const { url, title, vehicleId } = useLocalSearchParams<{ url: string; title: string; vehicleId?: string }>();
  const router = useRouter();
  const [page, setPage] = useState<DiagramPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [local, setLocal] = useState<Record<string, string>>({});
  const [status, setStatus] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    getDiagramPage(url, attempt > 0)
      .then(async (p) => {
        if (!alive) return;
        setPage(p);
        const imgs = p.blocks.filter((b) => b.type === 'img').map((b) => (b as { src: string }).src);
        if (!imgs.length) return;
        // show what is already on the phone, then save the rest
        const have: Record<string, string> = {};
        for (const src of imgs) {
          const l = await localImage(src);
          if (l) have[src] = l;
        }
        if (alive) setLocal({ ...have });
        if (Object.keys(have).length === imgs.length) {
          setStatus('Saved on this phone ✓');
          return;
        }
        setStatus('Saving for offline use…');
        let ok = 0;
        for (const src of imgs) {
          try {
            have[src] = await storeImage(src);
            ok++;
            if (alive) setLocal({ ...have });
          } catch {
            // keep going; image still shows from the web
          }
        }
        if (vehicleId && ok) await markSaved(Number(vehicleId), { url, title: p.title, images: imgs.length, savedAt: Date.now() });
        if (alive) setStatus(ok === imgs.length ? 'Saved on this phone ✓' : `Saved ${ok}/${imgs.length} images`);
      })
      .catch((e) => alive && setError(String(e?.message ?? e)));
    return () => {
      alive = false;
    };
  }, [url, attempt, vehicleId]);

  // Everything stays inside the app: links into the manual open natively, anything else is hidden.
  const inManual = useCallback(
    (n: TreeNode) => !!n.url && n.url.split('/')[2] === url.split('/')[2] && !/\/about\.html$/.test(n.url),
    [url],
  );
  const open = useCallback(
    (n: TreeNode) => {
      if (!inManual(n)) return;
      router.push({ pathname: '/wiring', params: { url: n.url!, title: n.title, vehicleId: vehicleId ?? '' } });
    },
    [router, vehicleId, inManual],
  );

  if (error)
    return (
      <View style={[s.screen, s.pad]}>
        <Stack.Screen options={{ title }} />
        <Text style={s.text}>Could not load this diagram: {error}</Text>
        <Text style={s.muted}>No internet, or the source is down. Pages you opened before still work offline.</Text>
        <Button title="Retry" onPress={() => { setError(null); setAttempt((a) => a + 1); }} />
      </View>
    );
  if (!page) return <Loading />;

  return (
    <View style={s.screen}>
      <Stack.Screen options={{ title: page.title }} />
      {status ? (
        <Text style={{ color: status.includes('✓') ? colors.ok : colors.accent, paddingHorizontal: space.lg, paddingVertical: 6, backgroundColor: colors.card }}>
          {status}
        </Text>
      ) : null}
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        {page.tree.length > 0 && <Tree nodes={page.tree} onOpen={open} />}
        {page.blocks.map((b, i) => {
          if (b.type === 'h')
            return (
              <Text key={i} style={[s.text, { fontWeight: '700', paddingHorizontal: space.lg, paddingTop: space.md }]}>
                {b.text}
              </Text>
            );
          if (b.type === 'text')
            return (
              <Text key={i} style={[s.muted, { paddingHorizontal: space.lg, paddingTop: space.sm }]}>
                {b.text}
              </Text>
            );
          return <Diagram key={i} src={local[b.src] ?? b.src} title={page.title} />;
        })}
        {page.related.some(inManual) && (
          <>
            <SectionTitle>Related in this manual</SectionTitle>
            <Tree nodes={page.related.filter(inManual)} onOpen={open} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Diagram({ src, title }: { src: string; title: string }) {
  const router = useRouter();
  const [ratio, setRatio] = useState(0.75);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/viewer', params: { uri: src, kind: 'image', title } })}
      style={{ margin: space.md, backgroundColor: '#fff', borderRadius: 8, overflow: 'hidden' }}
    >
      <Image
        source={{ uri: src }}
        style={{ width: '100%', aspectRatio: ratio }}
        contentFit="contain"
        onLoad={(e) => e.source.width && setRatio(e.source.width / e.source.height)}
        transition={150}
      />
      <Text style={{ color: '#333', fontSize: 12, textAlign: 'center', padding: 4 }}>Tap to zoom</Text>
    </Pressable>
  );
}

import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Button, Empty, Loading, SectionTitle, s } from '../components/ui';
import { engineKey, ewdPage, forEngineItems, pdfsOf, type EwdItem, type EwdPage } from '../lib/ewd';
import { getOrDownloadPdf } from '../lib/library';
import { colors, space } from '../lib/theme';
import { storeImage } from '../lib/wiring';

/**
 * Native reader for factory wiring manuals (index → system → PDFs + connectors).
 * Only this car's engine is shown unless the user asks for all engines.
 */
export default function EwdScreen() {
  const p = useLocalSearchParams<{ url: string; title?: string; vehicleId?: string; engine?: string }>();
  const router = useRouter();
  const db = useSQLiteContext();
  const [page, setPage] = useState<EwdPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [allEngines, setAllEngines] = useState(false);
  const [busy, setBusy] = useState('');
  const [showConn, setShowConn] = useState(false);
  const key = engineKey(p.engine);
  const vid = p.vehicleId ? Number(p.vehicleId) : null;

  useEffect(() => {
    let alive = true;
    ewdPage(p.url, attempt > 0)
      .then((r) => alive && setPage(r))
      .catch((e) => alive && setError(String(e?.message ?? e)));
    return () => {
      alive = false;
    };
  }, [p.url, attempt]);

  const groups = useMemo(
    () =>
      (page?.groups ?? [])
        .map((g) => ({ ...g, items: allEngines ? g.items : forEngineItems(g.items, key) }))
        .filter((g) => g.items.length),
    [page, allEngines, key],
  );
  const hidden = (page?.groups ?? []).reduce((n, g) => n + g.items.length, 0) - groups.reduce((n, g) => n + g.items.length, 0);

  const pdfTitle = (i: EwdItem) => `${page?.title ?? ''} · ${i.title}${i.variant ? ` (${i.variant})` : ''}`;

  const open = async (i: EwdItem) => {
    if (i.kind === 'page' && !/\/site\//.test(i.url)) {
      // plain manual pages (introduction, abbreviations…) have no list layout: show them as they are
      router.push({ pathname: '/web', params: { url: i.url, vehicleId: p.vehicleId ?? '' } });
      return;
    }
    if (i.kind === 'page') {
      router.push({ pathname: '/ewd', params: { url: i.url, title: i.title, vehicleId: p.vehicleId ?? '', engine: p.engine ?? '' } });
      return;
    }
    if (!vid) return Alert.alert('Open this from a car so the PDF can be saved to it.');
    setBusy('Opening PDF…');
    try {
      const doc = await getOrDownloadPdf(db, vid, i.url, pdfTitle(i));
      router.push({ pathname: '/pdf', params: { uri: doc.path, title: doc.title } });
    } catch (e) {
      Alert.alert('Download failed', String(e));
    } finally {
      setBusy('');
    }
  };

  /** "All the PDFs at once": save every diagram of this page on the phone. */
  const saveAll = async () => {
    if (!page || !vid) return;
    const list = pdfsOf({ ...page, groups });
    let ok = 0;
    for (const [n, i] of list.entries()) {
      setBusy(`Saving ${n + 1} / ${list.length}…`);
      try {
        await getOrDownloadPdf(db, vid, i.url, pdfTitle(i));
        ok++;
      } catch {
        // keep going
      }
    }
    setBusy('');
    Alert.alert('Saved on this phone', `${ok} of ${list.length} diagrams saved. They open offline from the Wiring tab.`);
  };

  const openConnector = async (img: string, title: string) => {
    setBusy('Opening connector…');
    try {
      const local = await storeImage(img);
      router.push({ pathname: '/viewer', params: { uri: local, kind: 'image', title } });
    } catch {
      router.push({ pathname: '/viewer', params: { uri: img, kind: 'image', title } });
    } finally {
      setBusy('');
    }
  };

  if (error)
    return (
      <View style={[s.screen, s.pad]}>
        <Stack.Screen options={{ title: p.title ?? 'Factory wiring' }} />
        <Text style={s.text}>Could not load this page: {error}</Text>
        <Text style={s.muted}>No internet, or the source is busy. Pages you opened before work offline.</Text>
        <Button title="Retry" onPress={() => { setError(null); setAttempt((a) => a + 1); }} />
      </View>
    );
  if (!page) return <Loading />;

  const pdfCount = pdfsOf({ ...page, groups }).length;

  return (
    <View style={s.screen}>
      <Stack.Screen options={{ title: page.title }} />
      {busy ? (
        <Text style={{ color: colors.accent, paddingHorizontal: space.lg, paddingVertical: 6, backgroundColor: colors.card }}>{busy}</Text>
      ) : null}
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        {key && (hidden > 0 || allEngines) ? (
          <Pressable onPress={() => setAllEngines(!allEngines)} style={{ padding: space.lg, backgroundColor: colors.card }}>
            <Text style={s.muted}>
              {allEngines ? 'Showing all engines. ' : `Showing ${key} engine only (${hidden} items for other engines hidden). `}
              <Text style={{ color: colors.accent, fontWeight: '700' }}>{allEngines ? `Only ${key}` : 'Show all engines'}</Text>
            </Text>
          </Pressable>
        ) : null}
        {pdfCount > 1 && vid ? (
          <View style={{ paddingHorizontal: space.lg, paddingTop: space.md }}>
            <Button title={`Save all ${pdfCount} diagrams for offline`} variant="secondary" onPress={saveAll} disabled={!!busy} />
          </View>
        ) : null}
        {groups.map((g, gi) => (
          <View key={`${g.title}-${gi}`}>
            {g.title ? <SectionTitle>{g.title}</SectionTitle> : null}
            {g.items.map((i, ii) => (
              <Pressable key={`${i.url}-${ii}`} onPress={() => open(i)} disabled={!!busy}>
                {({ pressed }) => (
                  <View
                    style={{
                      flexDirection: 'row', alignItems: 'center', padding: space.lg, gap: space.sm,
                      backgroundColor: pressed ? colors.cardAlt : colors.card, borderBottomWidth: 1, borderBottomColor: colors.border,
                    }}
                  >
                    <Text style={{ color: colors.accent, width: 22 }}>{i.kind === 'pdf' ? '📄' : '⚡'}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>{i.title}</Text>
                      {i.variant ? <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{i.variant}</Text> : null}
                    </View>
                    <Text style={{ color: colors.muted, fontSize: 20 }}>›</Text>
                  </View>
                )}
              </Pressable>
            ))}
          </View>
        ))}
        {page.connectors.length > 0 && (
          <>
            <Pressable onPress={() => setShowConn(!showConn)}>
              <SectionTitle>{showConn ? '▾' : '▸'} Connectors ({page.connectors.length})</SectionTitle>
            </Pressable>
            {showConn &&
              page.connectors.map((c, i) => (
                <Pressable key={`${c.code}-${i}`} onPress={() => openConnector(c.img, `${c.code} ${c.name}`)} disabled={!!busy}>
                  {({ pressed }) => (
                    <View style={{ padding: space.md, paddingHorizontal: space.lg, backgroundColor: pressed ? colors.cardAlt : colors.card, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                      <Text style={{ color: colors.text, fontWeight: '600' }}>
                        <Text style={{ color: colors.accent }}>{c.code}</Text>  {c.name}
                      </Text>
                      {c.info ? <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{c.info}</Text> : null}
                    </View>
                  )}
                </Pressable>
              ))}
          </>
        )}
        {!groups.length && !page.connectors.length && <Empty text="Nothing on this page for this engine. Tap “Show all engines”." />}
      </ScrollView>
    </View>
  );
}

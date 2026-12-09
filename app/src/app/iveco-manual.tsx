import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';

import { Chip, Input, Row, SectionTitle, s } from '../components/ui';
import {
  IVECO_MANUALS,
  ivecoManual,
  manualPdfUri,
  searchManual,
  type IvecoManual,
  type ManualCategory,
  type SearchHit,
} from '../lib/iveco';
import { colors, space } from '../lib/theme';

type Engine = 'F1A' | 'F1C' | null;

/** "2.3", "F1AE0481", "2.3 HPI"… → F1A; "3.0", "F1CE…" → F1C. */
function engineOf(text?: string): Engine {
  if (!text) return null;
  if (/F1A|2[.,]3/i.test(text)) return 'F1A';
  if (/F1C|3[.,]0/i.test(text)) return 'F1C';
  return null;
}

/**
 * Bundled Iveco manuals by category: Body Computer / Controller, engine ECU, tachograph, wiring
 * cards, connectors… Everything is in the app and works offline. Without an id, lists the manuals.
 */
export default function IvecoManualScreen() {
  const { id, engine: engineParam } = useLocalSearchParams<{ id?: string; engine?: string }>();
  const router = useRouter();
  const manual = id ? ivecoManual(id) : undefined;

  if (!manual)
    return (
      <View style={s.screen}>
        <Stack.Screen options={{ title: 'Iveco manuals' }} />
        <Text style={[s.muted, { padding: space.lg }]}>
          Electrical sections of Iveco factory repair manuals, built into the app: wiring diagrams, connectors, pin-outs, control units
          and engine electronics. Troubleshooting and mechanical pages are left out. Works offline.
        </Text>
        {IVECO_MANUALS.map((m) => (
          <Row
            key={m.id}
            title={m.title}
            subtitle={`${m.covers} · ${m.data.pages} pages`}
            onPress={() => router.push({ pathname: '/iveco-manual', params: { id: m.id } })}
          />
        ))}
      </View>
    );

  return <ManualView manual={manual} initialEngine={engineOf(engineParam)} />;
}

function ManualView({ manual, initialEngine }: { manual: IvecoManual; initialEngine: Engine }) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [engine, setEngine] = useState<Engine>(initialEngine);
  const hits = useMemo(() => searchManual(manual.data, query), [manual, query]);
  const searching = query.trim().length >= 2;
  const hasEngines = manual.data.categories.some((c) => c.id === 'f1a');
  // with an engine chosen, the other engine's category is hidden
  const categories = manual.data.categories.filter((c) => !engine || !['f1a', 'f1c'].includes(c.id) || c.id === engine.toLowerCase());

  /** Shows the category's pages only, starting at the chosen one. */
  const show = async (category: ManualCategory, page?: number, title?: string) => {
    try {
      const uri = await manualPdfUri(manual);
      router.push({
        pathname: '/pdf',
        params: {
          uri,
          title: title ?? category.title,
          pages: category.items.map((i) => i.p).join(','),
          ...(page ? { page: String(page) } : {}),
        },
      });
    } catch (e) {
      Alert.alert('Could not open the manual', e instanceof Error ? e.message : String(e));
    }
  };

  const showHit = (h: SearchHit) => {
    if (h.kind === 'page') return show(h.category, h.page, h.title);
    if (!h.pages.length) return Alert.alert(h.code, `${h.description}\n\nOnly listed in the component code table.`);
    // a code: open every page that mentions it
    const all: ManualCategory = { id: 'code', title: `${h.code} · ${h.description}`, subtitle: '', items: h.pages.map((p) => ({ t: '', p, m: 0 })) };
    return show(all);
  };

  return (
    <View style={s.screen}>
      <Stack.Screen options={{ title: manual.title }} />
      {/* outside the lists, so the keyboard stays open when results replace the categories */}
      <View style={[s.pad, { paddingBottom: 0 }]}>
        {!searching && (
          <Text style={s.muted}>
            {manual.print}: {manual.data.pages} pages of wiring diagrams, connectors, pin-outs and control units. Troubleshooting and
            mechanical pages are left out. Works offline.
          </Text>
        )}
        {!searching && hasEngines && (
          <View style={{ gap: space.sm }}>
            <Text style={s.muted}>
              Engine (code on the engine block: F1AE… = 2.3, F1CE… = 3.0; see “Which engine?” below):
            </Text>
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <Chip label="Both" active={!engine} onPress={() => setEngine(null)} />
              <Chip label="F1A 2.3" active={engine === 'F1A'} onPress={() => setEngine('F1A')} />
              <Chip label="F1C 3.0" active={engine === 'F1C'} onPress={() => setEngine('F1C')} />
            </View>
          </View>
        )}
        <Input
          placeholder="Search: code (85157), connector, pin function…"
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
      </View>
      {searching ? (
        <FlatList
          data={hits}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={<SectionTitle>{hits.length ? `${hits.length} result${hits.length === 1 ? '' : 's'}` : 'No results'}</SectionTitle>}
          keyExtractor={(h) => (h.kind === 'code' ? `c-${h.code}` : `p-${h.page}`)}
          renderItem={({ item: h }) =>
            h.kind === 'code' ? (
              <Row
                title={`${h.code}  ${h.description}`}
                subtitle={h.pages.length ? `Component / connector code · on ${h.pages.length} page${h.pages.length === 1 ? '' : 's'}` : 'Component code'}
                onPress={() => showHit(h)}
              />
            ) : (
              <Row title={h.title} subtitle={`${h.category.title}${h.snippet ? ` · ${h.snippet}` : ''}`} onPress={() => showHit(h)} />
            )
          }
        />
      ) : (
        <FlatList
          data={categories}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={<SectionTitle>Categories</SectionTitle>}
          keyExtractor={(c) => c.id}
          renderItem={({ item: c }) => (
            <View>
              <Pressable onPress={() => setOpen(open === c.id ? null : c.id)}>
                {({ pressed }) => (
                  <View style={[s.row, pressed && { backgroundColor: colors.cardAlt }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.rowTitle}>{c.title}</Text>
                      <Text style={s.rowSub}>{`${c.items.length} page${c.items.length === 1 ? '' : 's'} · ${c.subtitle}`}</Text>
                    </View>
                    <Text style={[s.chevron, { transform: [{ rotate: open === c.id ? '90deg' : '0deg' }] }]}>›</Text>
                  </View>
                )}
              </Pressable>
              {open === c.id && (
                <View style={{ backgroundColor: colors.bg, paddingLeft: space.md }}>
                  <Row title={`Open all ${c.items.length} pages`} subtitle="Scroll through the whole category · pinch to zoom" onPress={() => show(c)} />
                  {c.items.map((i) => (
                    <Row key={`${c.id}-${i.p}`} title={i.t} subtitle={`Page ${i.m} of the full manual PDF`} onPress={() => show(c, i.p, i.t)} />
                  ))}
                </View>
              )}
            </View>
          )}
        />
      )}
    </View>
  );
}

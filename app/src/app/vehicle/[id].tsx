import * as ImagePicker from 'expo-image-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, SectionList, Text, View } from 'react-native';

import { SaveSheet } from '../../components/SaveSheet';
import { WiringTab } from '../../components/WiringTab';
import { Button, Card, Chip, Empty, Loading, Row, SectionTitle, s } from '../../components/ui';
import { DOC_CATEGORIES, vehicleLabel, type Doc, type DocCategory, type Note, type Vehicle } from '../../lib/db';
import { deleteDoc, formatSize, importFromDevice, openExternally } from '../../lib/library';
import { getRecalls, type Recall } from '../../lib/nhtsa';
import { sourcesFor, type SourceLink } from '../../lib/sources';
import { colors, space } from '../../lib/theme';

type Tab = 'wiring' | 'library' | 'online' | 'recalls' | 'notes';
const TABS: { key: Tab; label: string }[] = [
  { key: 'wiring', label: '⚡ Wiring' },
  { key: 'library', label: 'Offline library' },
  { key: 'online', label: 'Online sources' },
  { key: 'recalls', label: 'Recalls' },
  { key: 'notes', label: 'Notes & pinouts' },
];

export default function VehicleHub() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const vehicleId = Number(id);
  const db = useSQLiteContext();
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [tab, setTab] = useState<Tab>('wiring');

  useEffect(() => {
    db.getFirstAsync<Vehicle>('SELECT * FROM vehicles WHERE id = ?', vehicleId).then(setVehicle);
  }, [db, vehicleId]);

  if (!vehicle) return <Loading />;

  return (
    <View style={s.screen}>
      <Stack.Screen options={{ title: `${vehicle.year} ${vehicle.make} ${vehicle.model}` }} />
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, padding: space.md }}>
          {TABS.map((t) => (
            <Chip key={t.key} label={t.label} active={tab === t.key} onPress={() => setTab(t.key)} />
          ))}
        </ScrollView>
      </View>
      {tab === 'wiring' && <WiringTab vehicle={vehicle} onVehicleChange={setVehicle} />}
      {tab === 'library' && <Library vehicle={vehicle} />}
      {tab === 'online' && <Online vehicle={vehicle} />}
      {tab === 'recalls' && <Recalls vehicle={vehicle} />}
      {tab === 'notes' && <Notes vehicle={vehicle} />}
    </View>
  );
}

function Library({ vehicle }: { vehicle: Vehicle }) {
  const db = useSQLiteContext();
  const router = useRouter();
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<null | 'import' | 'photo'>(null);

  const load = useCallback(() => {
    db.getAllAsync<Doc>('SELECT * FROM docs WHERE vehicle_id = ? ORDER BY category, title', vehicle.id).then(setDocs);
  }, [db, vehicle.id]);
  useFocusEffect(load);

  const doImport = async (title: string, category: DocCategory) => {
    const mode = sheet;
    setSheet(null);
    setBusy(true);
    try {
      if (mode === 'import') {
        const n = await importFromDevice(db, vehicle.id, category);
        if (n) Alert.alert('Saved', `${n} document${n === 1 ? '' : 's'} saved on this phone.`);
      } else {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) return;
        const shot = await ImagePicker.launchCameraAsync({ quality: 0.85 });
        if (shot.canceled) return;
        const dir = new Directory(Paths.document, 'library', `v${vehicle.id}`);
        dir.create({ intermediates: true, idempotent: true });
        const dest = new File(dir, `${Date.now().toString(36)}_photo.jpg`);
        await new File(shot.assets[0].uri).copy(dest);
        await db.runAsync(
          `INSERT INTO docs (vehicle_id, title, category, kind, path, size, source_url, created_at)
           VALUES (?, ?, ?, 'image', ?, ?, NULL, ?)`,
          vehicle.id, title, category, dest.uri, dest.size ?? null, Date.now(),
        );
      }
    } catch (e) {
      Alert.alert('Import failed', String(e));
    } finally {
      setBusy(false);
      load();
    }
  };

  const open = async (d: Doc) => {
    if (d.kind === 'pdf') {
      router.push({ pathname: '/pdf', params: { uri: d.path, title: d.title } });
      return;
    }
    if (d.kind === 'other') {
      try {
        await openExternally(d);
      } catch {
        Alert.alert('No viewer', 'No app on this phone can open this file type.');
      }
      return;
    }
    router.push({ pathname: '/viewer', params: { uri: d.path, kind: d.kind, title: d.title } });
  };

  const remove = (d: Doc) =>
    Alert.alert('Delete document?', d.title, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteDoc(db, d).then(load) },
    ]);

  const sections = DOC_CATEGORIES.map((c) => ({
    title: c.label,
    data: (docs ?? []).filter((d) => d.category === c.key),
  })).filter((sct) => sct.data.length);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', gap: space.sm, paddingHorizontal: space.md }}>
        <Button title="Import files" onPress={() => setSheet('import')} style={{ flex: 1 }} disabled={busy} />
        <Button title="Take photo" variant="secondary" onPress={() => setSheet('photo')} style={{ flex: 1 }} disabled={busy} />
      </View>
      {busy && <Loading />}
      {!docs ? (
        <Loading />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(d) => String(d.id)}
          renderSectionHeader={({ section }) => <SectionTitle>{section.title}</SectionTitle>}
          renderItem={({ item }) => (
            <Row
              title={item.title}
              subtitle={[item.kind.toUpperCase(), formatSize(item.size), item.source_url ? 'from web' : 'imported']
                .filter(Boolean)
                .join(' · ')}
              onPress={() => open(item)}
              onLongPress={() => remove(item)}
            />
          )}
          ListEmptyComponent={
            <Empty
              text={
                'Nothing saved for this car yet.\n\n• Import PDFs, images or ZIP manuals from your phone\n' +
                '• Take photos of fuse boxes / connectors\n• Or open "Online sources" and tap Save on any page or file\n\n' +
                'Everything saved here stays on the phone and works without internet.'
              }
            />
          }
        />
      )}
      <SaveSheet
        visible={!!sheet}
        heading={sheet === 'photo' ? 'Save photo' : 'Import files'}
        defaultTitle={sheet === 'photo' ? 'Photo' : 'Imported file'}
        onCancel={() => setSheet(null)}
        onSave={doImport}
      />
    </View>
  );
}

function Online({ vehicle }: { vehicle: Vehicle }) {
  const router = useRouter();
  const [links, setLinks] = useState<SourceLink[] | null>(null);
  useEffect(() => {
    sourcesFor(vehicle.make, vehicle.year).then(setLinks);
  }, [vehicle.make, vehicle.year]);
  if (!links) return <Loading />;
  return (
    <ScrollView>
      <Text style={[s.muted, { paddingHorizontal: space.lg, paddingBottom: space.sm }]}>
        Opens inside the app. Use “Save” in the browser to keep a page or file in this car’s offline library.
      </Text>
      {links.map((l) => (
        <Row
          key={l.url}
          title={l.title}
          subtitle={l.subtitle}
          onPress={() => router.push({ pathname: '/web', params: { url: l.url, vehicleId: String(vehicle.id) } })}
        />
      ))}
      <Row
        title="Trouble code lookup"
        subtitle="Built-in generic OBD-II list (offline)"
        onPress={() => router.push('/dtc')}
      />
    </ScrollView>
  );
}

function Recalls({ vehicle }: { vehicle: Vehicle }) {
  const [data, setData] = useState<Recall[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    getRecalls(vehicle.make, vehicle.model, vehicle.year)
      .then(setData)
      .catch(() => setError(true));
  }, [vehicle]);
  if (error) return <Empty text="No internet and no cached recall data for this car yet." />;
  if (!data) return <Loading />;
  return (
    <ScrollView contentContainerStyle={s.pad}>
      <Text style={s.muted}>Source: NHTSA (US-market recalls). {data.length} found.</Text>
      {data.map((r) => (
        <Card key={r.campaign + r.component} style={{ gap: space.xs }}>
          <Text style={[s.text, { fontWeight: '700' }]}>{r.component}</Text>
          <Text style={s.muted}>
            Campaign {r.campaign} · {r.date}
          </Text>
          <Text style={s.text}>{r.summary}</Text>
          {r.remedy ? <Text style={[s.muted, { color: colors.ok }]}>Remedy: {r.remedy}</Text> : null}
        </Card>
      ))}
      {!data.length && <Empty text="No recalls found for this make/model/year." />}
    </ScrollView>
  );
}

function Notes({ vehicle }: { vehicle: Vehicle }) {
  const db = useSQLiteContext();
  const router = useRouter();
  const [notes, setNotes] = useState<Note[]>([]);
  const load = useCallback(() => {
    db.getAllAsync<Note>('SELECT * FROM notes WHERE vehicle_id = ? ORDER BY updated_at DESC', vehicle.id).then(setNotes);
  }, [db, vehicle.id]);
  useFocusEffect(load);
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: space.md }}>
        <Button
          title="New note / pinout"
          onPress={() => router.push({ pathname: '/note', params: { vehicleId: String(vehicle.id) } })}
        />
      </View>
      <ScrollView>
        {notes.map((n) => (
          <Row
            key={n.id}
            title={n.title}
            subtitle={n.body.split('\n')[0]}
            onPress={() => router.push({ pathname: '/note', params: { vehicleId: String(vehicle.id), id: String(n.id) } })}
          />
        ))}
        {!notes.length && (
          <Empty text={`Write fixes, measured values and ECU pinouts for the ${vehicleLabel(vehicle)}.`} />
        )}
      </ScrollView>
    </View>
  );
}

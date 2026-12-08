import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import type { Doc, Vehicle } from '../lib/db';
import { kolhosnikiFor, type SourceLink } from '../lib/sources';
import { colors, space } from '../lib/theme';
import {
  jdmHasMake,
  lemonVariants,
  lemonWiringIndex,
  listSaved,
  type SavedDiagram,
  type TreeNode,
  type Variant,
} from '../lib/wiring';
import { Tree } from './Tree';
import { Button, Empty, Loading, Row, SectionTitle, s } from './ui';

export function WiringTab({ vehicle, onVehicleChange }: { vehicle: Vehicle; onVehicleChange: (v: Vehicle) => void }) {
  const router = useRouter();
  const db = useSQLiteContext();
  const [saved, setSaved] = useState<SavedDiagram[]>([]);
  const [pdfs, setPdfs] = useState<Doc[]>([]);
  const [kol, setKol] = useState<SourceLink | null>(null);

  useFocusEffect(
    useCallback(() => {
      listSaved(vehicle.id).then(setSaved);
      db.getAllAsync<Doc>("SELECT * FROM docs WHERE vehicle_id = ? AND category IN ('wiring', 'connector') ORDER BY id DESC", vehicle.id).then(setPdfs);
    }, [vehicle.id, db]),
  );
  useEffect(() => {
    kolhosnikiFor(vehicle.make).then(setKol);
  }, [vehicle.make]);

  const openLemon = (n: TreeNode) =>
    router.push({ pathname: '/wiring', params: { url: n.url!, title: n.title, vehicleId: String(vehicle.id) } });

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      {saved.length + pdfs.length > 0 && (
        <>
          <SectionTitle>Saved on this phone · works offline</SectionTitle>
          {saved.map((d) => (
            <Row
              key={d.url}
              title={d.title}
              subtitle={`${d.images} diagram image${d.images === 1 ? '' : 's'}`}
              onPress={() => openLemon({ title: d.title, url: d.url })}
            />
          ))}
          {pdfs.map((d) => (
            <Row
              key={`doc-${d.id}`}
              title={d.title}
              subtitle={d.kind === 'pdf' ? 'PDF diagram' : d.kind.toUpperCase()}
              onPress={() =>
                d.kind === 'pdf'
                  ? router.push({ pathname: '/pdf', params: { uri: d.path, title: d.title } })
                  : router.push({ pathname: '/viewer', params: { uri: d.path, kind: d.kind, title: d.title } })
              }
            />
          ))}
        </>
      )}

      <SectionTitle>Source 1 · LEMON / CHARM (shown in the app)</SectionTitle>
      <LemonSection vehicle={vehicle} onVehicleChange={onVehicleChange} onOpen={openLemon} />

      {jdmHasMake(vehicle.make) && (
        <>
          <SectionTitle>Source 2 · JDM factory manuals</SectionTitle>
          <Row
            title={`JDM FSM · ${vehicle.make} ${vehicle.model}`}
            subtitle="Factory service manuals & wiring diagrams by chassis code"
            onPress={() =>
              router.push({
                pathname: '/jdm',
                params: { make: vehicle.make, model: vehicle.model, year: String(vehicle.year), vehicleId: String(vehicle.id) },
              })
            }
          />
        </>
      )}

      {kol && (
        <>
          <SectionTitle>Source 3 · Kolhosniki</SectionTitle>
          <Row
            title={kol.title}
            subtitle={kol.subtitle}
            onPress={() => router.push({ pathname: '/web', params: { url: kol.url, vehicleId: String(vehicle.id) } })}
          />
        </>
      )}
    </ScrollView>
  );
}

function LemonSection({
  vehicle, onVehicleChange, onOpen,
}: {
  vehicle: Vehicle;
  onVehicleChange: (v: Vehicle) => void;
  onOpen: (n: TreeNode) => void;
}) {
  const db = useSQLiteContext();
  const [variants, setVariants] = useState<{ variants: Variant[]; modelFound: boolean; alias: string | null } | null>(null);
  const [index, setIndex] = useState<TreeNode[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const run = vehicle.wiring_variant
      ? lemonWiringIndex(vehicle.wiring_variant, attempt > 0).then((r) => alive && setIndex(r))
      : lemonVariants(vehicle.make, vehicle.year, vehicle.model, vehicle.engine).then((r) => alive && setVariants(r));
    run
      .catch((e) => alive && setError(String(e?.message ?? e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [vehicle, attempt]);

  const retry = () => {
    setError(null);
    setLoading(true);
    setAttempt((a) => a + 1);
  };

  const choose = async (v: Variant | null) => {
    await db.runAsync(
      'UPDATE vehicles SET wiring_variant = ?, wiring_variant_name = ? WHERE id = ?',
      v?.url ?? null, v ? `${v.name} · ${v.db}` : null, vehicle.id,
    );
    setIndex(null);
    setVariants(null);
    setLoading(true);
    onVehicleChange({ ...vehicle, wiring_variant: v?.url ?? null, wiring_variant_name: v ? `${v.name} · ${v.db}` : null });
  };

  if (loading) return <Loading />;
  if (error)
    return (
      <View style={{ padding: space.lg, gap: space.sm }}>
        <Text style={s.muted}>LEMON: {error}. Try again, or use the other sources below.</Text>
        <Button title="Retry" variant="secondary" onPress={retry} />
        {vehicle.wiring_variant && <Button title="Choose another variant" variant="secondary" onPress={() => choose(null)} />}
      </View>
    );

  if (!vehicle.wiring_variant) {
    if (!variants?.variants.length) return <Empty text={`No ${vehicle.year} ${vehicle.make} manuals on LEMON. Try the sources below.`} />;
    return (
      <View>
        <Text style={[s.muted, { paddingHorizontal: space.lg, paddingBottom: space.sm }]}>
          {variants.alias
            ? `${vehicle.model} is sold in the US as the ${variants.alias} (same car). Pick the exact variant:`
            : variants.modelFound
            ? 'Pick the exact variant (engine / drive) of this car so the wiring matches it:'
            : `“${vehicle.model}” wasn’t found by name for ${vehicle.year}. Pick the right model below:`}
        </Text>
        {variants.variants.map((v) => (
          <Pressable key={v.url} onPress={() => choose(v)}>
            {({ pressed }) => (
              <View
                style={{
                  padding: space.lg, borderBottomWidth: 1, borderBottomColor: colors.border,
                  backgroundColor: pressed ? colors.cardAlt : v.match ? '#2A2410' : colors.card,
                }}
              >
                <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>{v.name}</Text>
                <Text style={{ color: v.match ? colors.accent : colors.muted, fontSize: 12, marginTop: 2 }}>
                  {v.db === 'LEMON' ? 'LEMON (newer data, 2025)' : 'CHARM (OEM-style, best ≤2011)'}
                  {v.match ? ' · matches your engine code' : ''}
                </Text>
              </View>
            )}
          </Pressable>
        ))}
      </View>
    );
  }

  return (
    <View>
      <Row title={vehicle.wiring_variant_name ?? 'Selected manual'} subtitle="Tap to change variant" onPress={() => choose(null)} />
      {index?.length ? (
        <Tree nodes={index} onOpen={onOpen} />
      ) : (
        <Empty text="This manual has no wiring section. Choose another variant or use the sources below." />
      )}
    </View>
  );
}

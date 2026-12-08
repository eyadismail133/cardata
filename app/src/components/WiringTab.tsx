import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import type { Doc, Vehicle } from '../lib/db';
import { colors, space } from '../lib/theme';
import {
  bestVariant,
  jdmHasMake,
  lemonVariants,
  lemonWiringHome,
  listSaved,
  type SavedDiagram,
  type TreeNode,
  type Variant,
  type WiringHome,
} from '../lib/wiring';
import { Tree } from './Tree';
import { Button, Empty, Loading, Row, SectionTitle, s } from './ui';

/**
 * One screen, straight to the car: the system wiring list of this car's manual
 * (picked automatically), shown and saved inside the app. No website is opened.
 */
export function WiringTab({ vehicle, onVehicleChange }: { vehicle: Vehicle; onVehicleChange: (v: Vehicle) => void }) {
  const router = useRouter();
  const db = useSQLiteContext();
  const [saved, setSaved] = useState<SavedDiagram[]>([]);
  const [pdfs, setPdfs] = useState<Doc[]>([]);

  useFocusEffect(
    useCallback(() => {
      listSaved(vehicle.id).then(setSaved);
      db.getAllAsync<Doc>("SELECT * FROM docs WHERE vehicle_id = ? AND category IN ('wiring', 'connector') ORDER BY id DESC", vehicle.id).then(setPdfs);
    }, [vehicle.id, db]),
  );

  const openLemon = (n: TreeNode) =>
    router.push({ pathname: '/wiring', params: { url: n.url!, title: n.title, vehicleId: String(vehicle.id) } });

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <LemonSection vehicle={vehicle} onVehicleChange={onVehicleChange} onOpen={openLemon} />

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

      {jdmHasMake(vehicle.make) && (
        <>
          <SectionTitle>Japanese factory manuals</SectionTitle>
          <Row
            title={`JDM factory manuals · ${vehicle.make} ${vehicle.model}`}
            subtitle="Japanese-market factory manuals by chassis code · open and save inside the app"
            onPress={() =>
              router.push({
                pathname: '/jdm',
                params: { make: vehicle.make, model: vehicle.model, year: String(vehicle.year), vehicleId: String(vehicle.id) },
              })
            }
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
  const [variants, setVariants] = useState<{ variants: Variant[]; modelFound: boolean; alias: string | null; ambiguous: boolean } | null>(null);
  const [home, setHome] = useState<WiringHome | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);

  const choose = useCallback(
    async (v: Variant | null) => {
      const name = v ? `${v.name} · ${v.db}` : null;
      await db.runAsync('UPDATE vehicles SET wiring_variant = ?, wiring_variant_name = ? WHERE id = ?', v?.url ?? null, name, vehicle.id);
      setHome(null);
      setChoosing(false);
      setLoading(true);
      onVehicleChange({ ...vehicle, wiring_variant: v?.url ?? null, wiring_variant_name: name });
    },
    [db, vehicle, onVehicleChange],
  );

  useEffect(() => {
    let alive = true;
    let handedOver = false; // auto-chose a manual: the next run (new vehicle) finishes loading
    const run = async () => {
      if (vehicle.wiring_variant) {
        const h = await lemonWiringHome(vehicle.wiring_variant, vehicle, attempt > 0);
        if (alive) setHome(h);
        return;
      }
      const r = await lemonVariants(vehicle.make, vehicle.year, vehicle.model, vehicle.engine);
      if (!alive) return;
      setVariants(r);
      const best = bestVariant(r);
      if (best) {
        await choose(best); // straight to the car, no picker
        handedOver = true;
      }
    };
    run()
      .catch((e) => alive && setError(String(e?.message ?? e)))
      .finally(() => alive && !handedOver && setLoading(false));
    return () => {
      alive = false;
    };
  }, [vehicle, attempt, choose]);

  const retry = () => {
    setError(null);
    setLoading(true);
    setAttempt((a) => a + 1);
  };

  const showPicker = async () => {
    setChoosing(true);
    if (!variants) {
      try {
        setVariants(await lemonVariants(vehicle.make, vehicle.year, vehicle.model, vehicle.engine));
      } catch (e) {
        setError(String((e as Error)?.message ?? e));
      }
    }
  };

  if (loading) return <Loading />;
  if (error)
    return (
      <View style={{ padding: space.lg, gap: space.sm }}>
        <Text style={s.muted}>Could not load the wiring manual: {error}</Text>
        <Button title="Retry" variant="secondary" onPress={retry} />
        {vehicle.wiring_variant && <Button title="Use another manual" variant="secondary" onPress={showPicker} />}
      </View>
    );

  if (!vehicle.wiring_variant || choosing) {
    if (!variants) return <Loading />;
    if (!variants.variants.length) return <Empty text={`No ${vehicle.year} ${vehicle.make} manuals found. Try "More sources" below.`} />;
    return (
      <View>
        <Text style={[s.muted, { padding: space.lg, paddingBottom: space.sm }]}>
          {variants.alias
            ? `${vehicle.model} is sold in the US as the ${variants.alias} (same wiring). Choose the manual:`
            : variants.ambiguous
              ? `“${vehicle.model}” comes in several versions (e.g. 1500 / 2500 / 3500) with different wiring. Choose yours:`
              : variants.modelFound
              ? 'Choose the manual for this car. Trim levels (L, LE, SE…) share the same wiring — only engine matters.'
              : `“${vehicle.model}” wasn’t found for ${vehicle.year}. Choose the right model:`}
        </Text>
        {variants.variants.map((v, i) => (
          <Pressable key={v.url} onPress={() => choose(v)}>
            {({ pressed }) => (
              <View
                style={{
                  padding: space.lg, borderBottomWidth: 1, borderBottomColor: colors.border,
                  backgroundColor: pressed ? colors.cardAlt : i === 0 && variants.modelFound ? '#2A2410' : colors.card,
                }}
              >
                <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>{v.name}</Text>
                <Text style={{ color: v.match ? colors.accent : colors.muted, fontSize: 12, marginTop: 2 }}>
                  {v.db === 'LEMON' ? 'LEMON (newer data)' : 'CHARM (factory-style diagrams)'}
                  {v.match ? ' · matches your engine' : i === 0 && variants.modelFound ? ' · best match' : ''}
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
      <Pressable onPress={showPicker} style={{ paddingHorizontal: space.lg, paddingVertical: space.md, backgroundColor: colors.card }}>
        <Text style={s.muted}>
          Manual: <Text style={{ color: colors.text }}>{vehicle.wiring_variant_name ?? 'selected'}</Text>
          {'  '}
          <Text style={{ color: colors.accent, fontWeight: '700' }}>Change</Text>
        </Text>
        {!vehicle.engine && (
          <Text style={[s.muted, { marginTop: 2 }]}>Tip: add the engine (or decode the VIN) and only that engine’s diagrams are shown.</Text>
        )}
      </Pressable>
      {home?.systems.length ? (
        <>
          <SectionTitle>Wiring diagrams by system</SectionTitle>
          <Tree nodes={home.systems} onOpen={onOpen} />
        </>
      ) : (
        <Empty text="This manual has no wiring diagrams. Tap “Change” to pick another manual." />
      )}
      {!!home?.extras.length && (
        <>
          <SectionTitle>Connectors & locations</SectionTitle>
          <Tree nodes={home.extras} onOpen={onOpen} />
        </>
      )}
    </View>
  );
}

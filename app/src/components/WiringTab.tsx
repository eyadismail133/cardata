import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import type { Doc, Vehicle } from '../lib/db';
import { engineKey, findEwdManuals, type EwdManual } from '../lib/ewd';
import { kolhosnikiUrl } from '../lib/sources';
import { colors, space } from '../lib/theme';
import {
  bestVariant,
  engineMatches,
  jdmHasMake,
  jdmModelUrl,
  lemonVariants,
  lemonWiringHome,
  lemonYearUrl,
  listSaved,
  type SavedDiagram,
  type TreeNode,
  type Variant,
  type WiringHome,
} from '../lib/wiring';
import { Tree } from './Tree';
import { Button, Empty, Loading, Row, SectionTitle, s } from './ui';

type Variants = { variants: Variant[]; modelFound: boolean; alias: string | null; ambiguous: boolean; engineUnconfirmed: boolean };

/**
 * Straight to the car. Sources, best first:
 *  1. Factory wiring manual (EWD) for this exact engine — export-market engines such as 1VD-FTV
 *  2. LEMON / CHARM (US-market manuals), picked automatically only when the engine is confirmed
 *  3. Any source as a website inside the app, for anything not covered natively
 */
export function WiringTab({ vehicle, onVehicleChange }: { vehicle: Vehicle; onVehicleChange: (v: Vehicle) => void }) {
  const router = useRouter();
  const db = useSQLiteContext();
  const [saved, setSaved] = useState<SavedDiagram[]>([]);
  const [pdfs, setPdfs] = useState<Doc[]>([]);
  const [factoryFirst, setFactoryFirst] = useState(false);

  useFocusEffect(
    useCallback(() => {
      listSaved(vehicle.id).then(setSaved);
      db.getAllAsync<Doc>("SELECT * FROM docs WHERE vehicle_id = ? AND category IN ('wiring', 'connector') ORDER BY id DESC", vehicle.id).then(setPdfs);
    }, [vehicle.id, db]),
  );

  const openLemon = (n: TreeNode) =>
    router.push({ pathname: '/wiring', params: { url: n.url!, title: n.title, vehicleId: String(vehicle.id) } });

  // keyed siblings: swapping the order doesn't reload either section
  const factory = jdmHasMake(vehicle.make) ? <FactorySection key="factory" vehicle={vehicle} onEngineFound={setFactoryFirst} /> : null;
  const lemon = (
    <View key="lemon">
      {factoryFirst && <SectionTitle>US-market manual (LEMON)</SectionTitle>}
      <LemonSection vehicle={vehicle} onVehicleChange={onVehicleChange} onOpen={openLemon} />
    </View>
  );

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      {factoryFirst ? [factory, lemon] : [lemon, factory]}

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

      <WebsitesSection vehicle={vehicle} />
    </ScrollView>
  );
}

/** Factory wiring manuals (EWD) from JDM FSM, filtered to this car's engine. */
function FactorySection({ vehicle, onEngineFound }: { vehicle: Vehicle; onEngineFound: (yes: boolean) => void }) {
  const router = useRouter();
  const [manuals, setManuals] = useState<EwdManual[] | null>(null);
  const [failed, setFailed] = useState(false);
  const key = engineKey(vehicle.engine);

  useEffect(() => {
    let alive = true;
    findEwdManuals(vehicle)
      .then((m) => {
        if (!alive) return;
        setManuals(m);
        onEngineFound(m.some((x) => x.engineSystems > 0));
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [vehicle, onEngineFound]);

  const openFolder = () =>
    router.push({
      pathname: '/jdm',
      params: { make: vehicle.make, model: vehicle.model, year: String(vehicle.year), vehicleId: String(vehicle.id), engine: vehicle.engine ?? '' },
    });

  return (
    <View>
      <SectionTitle>Factory wiring manual (all markets)</SectionTitle>
      {!manuals && !failed && <Loading />}
      {manuals?.map((m) => (
        <Row
          key={m.folder}
          title={m.title}
          subtitle={
            m.site
              ? m.engineSystems
                ? `✓ ${m.engineSystems} systems for your ${key} engine · opens inside the app`
                : !m.allSystems
                  ? 'Factory wiring diagrams, relays and connectors · opens inside the app'
                  : key
                    ? `No ${key} systems in this manual · ${m.allSystems} systems for other engines`
                    : `${m.allSystems} systems · add the engine to see only yours`
              : 'PDF manual folder · opens inside the app'
          }
          onPress={() =>
            m.site
              ? router.push({
                  pathname: '/ewd',
                  params: { url: m.site, title: m.title, vehicleId: String(vehicle.id), engine: vehicle.engine ?? '' },
                })
              : router.push({ pathname: '/jdm', params: { url: m.folder, title: m.title, year: String(vehicle.year), vehicleId: String(vehicle.id), engine: vehicle.engine ?? '' } })
          }
        />
      ))}
      {(failed || manuals?.length === 0) && (
        <Text style={[s.muted, { paddingHorizontal: space.lg, paddingBottom: space.sm }]}>
          {failed ? 'Could not reach the factory manuals right now.' : `No factory wiring manual found for the ${vehicle.year} ${vehicle.model}.`}
        </Text>
      )}
      <Row title={`All factory manuals · ${vehicle.make} ${vehicle.model}`} subtitle="Service manuals and wiring by chassis code" onPress={openFolder} />
    </View>
  );
}

/** Every source as a website inside the app — the way to reach anything not shown natively. */
function WebsitesSection({ vehicle }: { vehicle: Vehicle }) {
  const router = useRouter();
  const [links, setLinks] = useState<{ title: string; subtitle: string; url: string }[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const out: { title: string; subtitle: string; url: string }[] = [];
      out.push({ title: 'LEMON Manuals website', subtitle: `${vehicle.make} ${vehicle.year} · all US-market manuals`, url: await lemonYearUrl(vehicle.make, vehicle.year) });
      if (jdmHasMake(vehicle.make)) {
        const j = await jdmModelUrl(vehicle.make, vehicle.model).catch(() => null);
        if (j) out.push({ title: 'JDM FSM website', subtitle: `${vehicle.make} ${j.exact ? vehicle.model : ''} · factory manuals`, url: j.url });
      }
      const k = await kolhosnikiUrl(vehicle.make);
      if (k) out.push({ title: 'Kolhosniki dealer wiring', subtitle: 'Needs a free Kolhosniki account: log in once inside the app', url: k });
      if (alive) setLinks(out);
    })().catch(() => {});
    return () => {
      alive = false;
    };
  }, [vehicle]);

  if (!links.length) return null;
  return (
    <>
      <SectionTitle>Open the website inside the app</SectionTitle>
      {links.map((l) => (
        <Row
          key={l.url}
          title={l.title}
          subtitle={l.subtitle}
          onPress={() => router.push({ pathname: '/web', params: { url: l.url, vehicleId: String(vehicle.id) } })}
        />
      ))}
    </>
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
  const [variants, setVariants] = useState<Variants | null>(null);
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
        <Text style={s.muted}>Could not load the US-market manual: {error}</Text>
        <Button title="Retry" variant="secondary" onPress={retry} />
        {vehicle.wiring_variant && <Button title="Use another manual" variant="secondary" onPress={showPicker} />}
      </View>
    );

  if (!vehicle.wiring_variant || choosing) {
    if (!variants) return <Loading />;
    if (!variants.variants.length) return <Empty text={`No ${vehicle.year} ${vehicle.make} manuals on LEMON. Use the factory manual or the websites below.`} />;
    return (
      <View>
        <Text style={[s.muted, { padding: space.lg, paddingBottom: space.sm }]}>
          {variants.engineUnconfirmed
            ? `These are US-market manuals; none of them shows your ${vehicle.engine} engine, so the wiring may differ. Prefer the factory manual for your engine, or pick one anyway:`
            : variants.alias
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
                  backgroundColor: pressed ? colors.cardAlt : v.match ? '#2A2410' : colors.card,
                }}
              >
                <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>{v.name}</Text>
                <Text style={{ color: v.match ? colors.accent : colors.muted, fontSize: 12, marginTop: 2 }}>
                  {v.db === 'LEMON' ? 'LEMON (newer data)' : 'CHARM (factory-style diagrams)'}
                  {v.match ? ' · matches your engine' : i === 0 && variants.modelFound && !variants.engineUnconfirmed ? ' · best match' : ''}
                </Text>
              </View>
            )}
          </Pressable>
        ))}
      </View>
    );
  }

  const vName = vehicle.wiring_variant_name ?? '';
  const mismatch = !!vehicle.engine && /\d\.\dL?\b/i.test(vName) && !engineMatches(vName, vehicle.engine);

  return (
    <View>
      <Pressable onPress={showPicker} style={{ paddingHorizontal: space.lg, paddingVertical: space.md, backgroundColor: colors.card }}>
        <Text style={s.muted}>
          Manual: <Text style={{ color: colors.text }}>{vehicle.wiring_variant_name ?? 'selected'}</Text>
          {'  '}
          <Text style={{ color: colors.accent, fontWeight: '700' }}>Change</Text>
        </Text>
        {mismatch && (
          <Text style={{ color: colors.danger, fontSize: 13, marginTop: 4 }}>
            This manual doesn’t show your {vehicle.engine} engine: engine wiring may differ. Use the factory manual for your engine.
          </Text>
        )}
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

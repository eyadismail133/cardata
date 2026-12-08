import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Button, Card, Input, Loading, s } from '../components/ui';
import { upsertVehicle } from '../lib/db';
import { decodeVin, type VinInfo } from '../lib/nhtsa';
import { colors, space } from '../lib/theme';

export default function VinScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const [vin, setVin] = useState('');
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<VinInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  const valid = /^[A-HJ-NPR-Z0-9]{17}$/i.test(vin.trim());

  const run = async () => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      setInfo(await decodeVin(vin));
    } catch {
      setError('Could not reach the VIN decoder. Check your internet connection.');
    } finally {
      setBusy(false);
    }
  };

  const add = async () => {
    if (!info) return;
    const id = await upsertVehicle(db, { make: info.make, model: info.model, year: info.year, engine: info.engine, vin: info.vin });
    router.replace(`/vehicle/${id}`);
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
      <Input
        placeholder="17-character VIN"
        value={vin}
        onChangeText={(t) => setVin(t.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
        autoCapitalize="characters"
        maxLength={17}
      />
      <Text style={s.muted}>{vin.length}/17 · letters I, O and Q are never used in a VIN</Text>
      <Button title="Decode" onPress={run} disabled={!valid || busy} />
      {busy && <Loading />}
      {error && <Text style={{ color: colors.danger }}>{error}</Text>}
      {info && (
        <Card style={{ gap: space.sm }}>
          <Text style={s.h1}>
            {info.year || '?'} {info.make || '?'} {info.model || '?'}
          </Text>
          {info.error && <Text style={[s.muted, { color: colors.accent }]}>Decoder note: {info.error}</Text>}
          {info.details.map((d) => (
            <View key={d.label} style={{ flexDirection: 'row' }}>
              <Text style={[s.muted, { width: 130 }]}>{d.label}</Text>
              <Text style={[s.text, { flex: 1 }]}>{d.value}</Text>
            </View>
          ))}
          <Text style={s.muted}>
            Decoder data: NHTSA vPIC (best coverage for US-market VINs; other markets may decode partially).
          </Text>
          <Button title="Add to my garage" onPress={add} disabled={!info.make || !info.model || !info.year} />
        </Card>
      )}
    </ScrollView>
  );
}

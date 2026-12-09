import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, FlatList, View } from 'react-native';

import { Button, Empty, Row, SectionTitle, s } from '../components/ui';
import { vehicleLabel, type Vehicle } from '../lib/db';
import { deleteVehicleFiles } from '../lib/library';
import { space } from '../lib/theme';

export default function Home() {
  const db = useSQLiteContext();
  const router = useRouter();
  const [garage, setGarage] = useState<(Vehicle & { docs: number })[]>([]);

  const load = useCallback(() => {
    db.getAllAsync<Vehicle & { docs: number }>(
      `SELECT v.*, (SELECT COUNT(*) FROM docs d WHERE d.vehicle_id = v.id) AS docs
       FROM vehicles v ORDER BY v.created_at DESC`,
    ).then(setGarage);
  }, [db]);

  useFocusEffect(load);

  const remove = (v: Vehicle) =>
    Alert.alert('Remove vehicle?', `${vehicleLabel(v)}\nIts saved files and notes on this phone will be deleted too.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          await db.runAsync('DELETE FROM vehicles WHERE id = ?', v.id);
          deleteVehicleFiles(v.id);
          load();
        },
      },
    ]);

  return (
    <View style={s.screen}>
      <View style={[s.pad, { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }]}>
        <Button title="Browse: Make → Model → Year" onPress={() => router.push('/browse')} style={{ width: '100%' }} />
        <Button title="Decode VIN" variant="secondary" onPress={() => router.push('/vin')} style={{ flex: 1 }} />
        <Button title="Trouble codes" variant="secondary" onPress={() => router.push('/dtc')} style={{ flex: 1 }} />
        <Button title="⚙" variant="secondary" onPress={() => router.push('/settings')} />
        <Button
          title="Iveco manuals · Daily Euro 4, Eurocargo Tector"
          variant="secondary"
          onPress={() => router.push('/iveco-manual')}
          style={{ width: '100%' }}
        />
      </View>
      <SectionTitle>My garage (works offline)</SectionTitle>
      <FlatList
        data={garage}
        keyExtractor={(v) => String(v.id)}
        renderItem={({ item }) => (
          <Row
            title={vehicleLabel(item)}
            subtitle={`${item.docs} saved document${item.docs === 1 ? '' : 's'}${item.vin ? ` · VIN ${item.vin}` : ''}`}
            onPress={() => router.push(`/vehicle/${item.id}`)}
            onLongPress={() => remove(item)}
          />
        )}
        ListEmptyComponent={
          <Empty text={'No vehicles yet.\nBrowse by make/model/year or decode a VIN to add one.\nLong-press a vehicle to remove it.'} />
        }
      />
    </View>
  );
}

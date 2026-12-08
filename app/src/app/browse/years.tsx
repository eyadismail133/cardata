import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { FlatList, Text, View } from 'react-native';

import { Input, Row, s } from '../../components/ui';
import { upsertVehicle } from '../../lib/db';

const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: THIS_YEAR + 1 - 1960 + 1 }, (_, i) => THIS_YEAR + 1 - i);

export default function Years() {
  const { make, model } = useLocalSearchParams<{ make: string; model: string }>();
  const db = useSQLiteContext();
  const router = useRouter();
  const [engine, setEngine] = useState('');

  const pick = async (year: number) => {
    const id = await upsertVehicle(db, { make, model, year, engine });
    router.dismissTo('/');
    router.push(`/vehicle/${id}`);
  };

  return (
    <View style={s.screen}>
      <Stack.Screen options={{ title: `${make} ${model}` }} />
      <View style={s.pad}>
        <Input
          placeholder="Engine / chassis code (optional, e.g. 2ZR-FE, E210)"
          value={engine}
          onChangeText={setEngine}
          autoCapitalize="characters"
        />
        <Text style={s.muted}>Same model with a different engine often has different wiring — add the code if you know it.</Text>
      </View>
      <FlatList
        data={YEARS}
        keyExtractor={(y) => String(y)}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => <Row title={String(item)} onPress={() => pick(item)} />}
      />
    </View>
  );
}

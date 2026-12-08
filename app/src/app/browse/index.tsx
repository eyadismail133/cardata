import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';

import { Input, Loading, Row, s } from '../../components/ui';
import { getMakes, POPULAR_MAKES } from '../../lib/nhtsa';

export default function Makes() {
  const router = useRouter();
  const [makes, setMakes] = useState<string[] | null>(null);
  const [q, setQ] = useState('');

  useEffect(() => {
    getMakes().then(setMakes);
  }, []);

  const list = useMemo(() => {
    if (!makes) return [];
    const query = q.trim().toUpperCase();
    if (!query) return [...POPULAR_MAKES, ...makes.filter((m) => !POPULAR_MAKES.includes(m))];
    const hits = makes.filter((m) => m.includes(query));
    return hits.includes(query) ? hits : [query, ...hits]; // allow any make typed by hand
  }, [makes, q]);

  return (
    <View style={s.screen}>
      <View style={s.pad}>
        <Input placeholder="Search make (e.g. Toyota)" value={q} onChangeText={setQ} autoCapitalize="characters" />
      </View>
      {!makes ? (
        <Loading />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(m, i) => `${m}-${i}`}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={30}
          renderItem={({ item, index }) => (
            <Row
              title={item}
              subtitle={!q && index < POPULAR_MAKES.length ? 'Popular' : undefined}
              onPress={() => router.push({ pathname: '/browse/models', params: { make: item } })}
            />
          )}
        />
      )}
    </View>
  );
}

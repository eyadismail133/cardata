import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';

import { Empty, Input, Loading, Row, s } from '../../components/ui';
import { getModels } from '../../lib/nhtsa';

export default function Models() {
  const { make } = useLocalSearchParams<{ make: string }>();
  const router = useRouter();
  const [models, setModels] = useState<string[] | null>(null);
  const [error, setError] = useState(false);
  const [q, setQ] = useState('');

  useEffect(() => {
    getModels(make)
      .then(setModels)
      .catch(() => {
        setModels([]);
        setError(true);
      });
  }, [make]);

  const list = useMemo(() => {
    const all = models ?? [];
    const query = q.trim();
    if (!query) return all;
    const hits = all.filter((m) => m.toLowerCase().includes(query.toLowerCase()));
    return hits.some((h) => h.toLowerCase() === query.toLowerCase()) ? hits : [query, ...hits];
  }, [models, q]);

  return (
    <View style={s.screen}>
      <Stack.Screen options={{ title: make }} />
      <View style={s.pad}>
        <Input placeholder="Search or type the model" value={q} onChangeText={setQ} />
      </View>
      {!models ? (
        <Loading />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(m, i) => `${m}-${i}`}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <Row title={item} onPress={() => router.push({ pathname: '/browse/years', params: { make, model: item } })} />
          )}
          ListEmptyComponent={
            <Empty
              text={
                error
                  ? 'No internet and no cached list for this make.\nType the model name above to continue.'
                  : 'No models found. Type the model name above to continue.'
              }
            />
          }
        />
      )}
    </View>
  );
}

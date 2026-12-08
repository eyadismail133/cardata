import { useMemo, useState } from 'react';
import { FlatList, Text, View } from 'react-native';

import { Card, Input, s } from '../components/ui';
import { searchCodes } from '../lib/dtc';
import { colors, space } from '../lib/theme';

export default function DtcScreen() {
  const [q, setQ] = useState('');
  const results = useMemo(() => searchCodes(q), [q]);

  return (
    <View style={s.screen}>
      <View style={s.pad}>
        <Input
          placeholder="Code (P0301) or word (misfire, lean, CAN)"
          value={q}
          onChangeText={setQ}
          autoCapitalize="characters"
        />
        <Text style={s.muted}>Generic OBD-II codes · works offline. Brand-specific codes: save the brand DTC list in the car’s library.</Text>
      </View>
      <FlatList
        data={results}
        keyExtractor={(d) => d.code}
        contentContainerStyle={{ padding: space.lg, paddingTop: 0, gap: space.sm }}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Card style={{ gap: space.xs }}>
            <Text style={[s.h1, { color: item.generic ? colors.accent : colors.muted }]}>{item.code}</Text>
            <Text style={s.text}>{item.title}</Text>
            <Text style={s.muted}>System: {item.system}</Text>
            <Text style={[s.muted, { marginTop: space.xs }]}>Check first:</Text>
            {item.checks.map((c) => (
              <Text key={c} style={s.text}>• {c}</Text>
            ))}
          </Card>
        )}
      />
    </View>
  );
}

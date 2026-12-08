import { useMemo, useState } from 'react';
import { FlatList, Text, View } from 'react-native';

import { Card, Input, s } from '../components/ui';
import { CODE_COUNT, searchCodes } from '../lib/dtc';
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
        <Text style={s.muted}>
          Built-in list: {CODE_COUNT} standard OBD-II codes (SAE J2012), checked one by one, works offline. A code not in the
          list is never guessed: you get only what its letters and digits tell for sure.
        </Text>
      </View>
      <FlatList
        data={results}
        keyExtractor={(d) => d.code}
        contentContainerStyle={{ padding: space.lg, paddingTop: 0, gap: space.sm }}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Card style={{ gap: space.xs }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Text style={[s.h1, { color: item.generic ? colors.accent : colors.muted }]}>{item.code}</Text>
              <Text style={{ color: item.generic ? colors.ok : colors.danger, fontSize: 12, fontWeight: '700' }}>
                {item.generic ? '✓ VERIFIED TITLE' : 'NOT IN LIST · NOT CONFIRMED'}
              </Text>
            </View>
            <Text style={s.text}>{item.title}</Text>
            <Text style={s.muted}>System: {item.system}</Text>
            <Text style={s.muted}>Defined by: {item.owner}</Text>
            <Text style={[s.muted, { marginTop: space.xs }]}>{item.generic ? 'Check first:' : 'General checks:'}</Text>
            {item.checks.map((c) => (
              <Text key={c} style={s.text}>• {c}</Text>
            ))}
          </Card>
        )}
      />
    </View>
  );
}

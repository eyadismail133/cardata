import { useEffect, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';

import { Button, Input, s } from '../components/ui';
import { DEFAULT_BASES, getBases, setBases, type SourceKey } from '../lib/sources';

const LABELS: Record<SourceKey, string> = {
  lemon: 'LEMON Manuals address',
  charm: 'CHARM address',
  jdmfsm: 'JDM FSM address',
  kolhosniki: 'Kolhosniki address',
};

export default function Settings() {
  const [bases, set] = useState<Record<SourceKey, string> | null>(null);
  useEffect(() => {
    getBases().then(set);
  }, []);
  if (!bases) return null;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Text style={s.muted}>
        These sites change domains often. If one stops loading, put its new address here (e.g. a mirror).
      </Text>
      {(Object.keys(LABELS) as SourceKey[]).map((k) => (
        <View key={k} style={{ gap: 6 }}>
          <Text style={s.text}>{LABELS[k]}</Text>
          <Input
            value={bases[k]}
            onChangeText={(v) => set({ ...bases, [k]: v })}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
        </View>
      ))}
      <Button
        title="Save"
        onPress={async () => {
          await setBases(bases);
          Alert.alert('Saved');
        }}
      />
      <Button title="Reset to defaults" variant="secondary" onPress={() => set({ ...DEFAULT_BASES })} />
    </ScrollView>
  );
}

import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { Button, Input, s } from '../components/ui';
import type { Note } from '../lib/db';
import { space } from '../lib/theme';

const PINOUT_TEMPLATE =
  'Connector: \nLocation: \n\nPin | Wire colour | Circuit | Expected value\n1   |             |         | \n2   |             |         | \n';

export default function NoteScreen() {
  const { vehicleId, id } = useLocalSearchParams<{ vehicleId: string; id?: string }>();
  const db = useSQLiteContext();
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  useEffect(() => {
    if (!id) return;
    db.getFirstAsync<Note>('SELECT * FROM notes WHERE id = ?', Number(id)).then((n) => {
      if (n) {
        setTitle(n.title);
        setBody(n.body);
      }
    });
  }, [db, id]);

  const save = async () => {
    const t = title.trim() || body.split('\n')[0].slice(0, 60) || 'Note';
    if (id) await db.runAsync('UPDATE notes SET title = ?, body = ?, updated_at = ? WHERE id = ?', t, body, Date.now(), Number(id));
    else
      await db.runAsync(
        'INSERT INTO notes (vehicle_id, title, body, updated_at) VALUES (?, ?, ?, ?)',
        Number(vehicleId), t, body, Date.now(),
      );
    router.back();
  };

  const remove = () =>
    Alert.alert('Delete note?', title, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          await db.runAsync('DELETE FROM notes WHERE id = ?', Number(id));
          router.back();
        },
      },
    ]);

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: id ? 'Edit note' : 'New note' }} />
      <Input placeholder="Title (e.g. ECU connector B pinout)" value={title} onChangeText={setTitle} />
      <Input
        placeholder="Write the fix, measurements or pinout…"
        value={body}
        onChangeText={setBody}
        multiline
        style={{ minHeight: 260, textAlignVertical: 'top', fontFamily: 'monospace', fontSize: 14 }}
      />
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button title="Insert pinout table" variant="secondary" onPress={() => setBody((b) => b + PINOUT_TEMPLATE)} style={{ flex: 1 }} />
        <Button title="Save" onPress={save} style={{ flex: 1 }} />
      </View>
      {id && <Button title="Delete" variant="danger" onPress={remove} />}
    </ScrollView>
  );
}

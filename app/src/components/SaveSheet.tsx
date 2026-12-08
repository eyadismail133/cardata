import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { DOC_CATEGORIES, type DocCategory } from '../lib/db';
import { colors, radius, space } from '../lib/theme';
import { Button, Chip, Input, s } from './ui';

type Props = {
  visible: boolean;
  heading: string;
  defaultTitle: string;
  onCancel: () => void;
  onSave: (title: string, category: DocCategory) => void;
};

/** Asks for a title and category before something is saved to a car's library. */
export function SaveSheet(props: Props) {
  // Remount the form each time it opens so it starts from the new default title.
  return props.visible ? <SaveForm key={props.defaultTitle} {...props} /> : null;
}

function SaveForm({ visible, heading, defaultTitle, onCancel, onSave }: Props) {
  const [title, setTitle] = useState(defaultTitle);
  const [category, setCategory] = useState<DocCategory>('wiring');

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <Pressable style={{ flex: 1, backgroundColor: '#0009' }} onPress={onCancel} />
      <View
        style={{
          backgroundColor: colors.bg, padding: space.lg, gap: space.md,
          borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, maxHeight: '75%',
        }}
      >
        <Text style={s.h1}>{heading}</Text>
        <Input value={title} onChangeText={setTitle} placeholder="Title" />
        <Text style={s.muted}>Category</Text>
        <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {DOC_CATEGORIES.map((c) => (
            <Chip key={c.key} label={c.label} active={category === c.key} onPress={() => setCategory(c.key)} />
          ))}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Button title="Cancel" variant="secondary" onPress={onCancel} style={{ flex: 1 }} />
          <Button
            title="Save offline"
            onPress={() => onSave(title.trim() || defaultTitle, category)}
            style={{ flex: 2 }}
          />
        </View>
      </View>
    </Modal>
  );
}

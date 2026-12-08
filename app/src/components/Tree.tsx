import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { TreeNode } from '../lib/wiring';
import { colors, space } from '../lib/theme';

/** Native expandable list for manual trees (folders open in place, pages call onOpen). */
export function Tree({ nodes, onOpen, depth = 0 }: { nodes: TreeNode[]; onOpen: (n: TreeNode) => void; depth?: number }) {
  return (
    <View>
      {nodes.map((n, i) => (
        <TreeItem key={`${n.title}-${i}`} node={n} onOpen={onOpen} depth={depth} />
      ))}
    </View>
  );
}

function TreeItem({ node, onOpen, depth }: { node: TreeNode; onOpen: (n: TreeNode) => void; depth: number }) {
  const [open, setOpen] = useState(false);
  const isFolder = !!node.children;
  const icon = isFolder ? (open ? '▾' : '▸') : node.kind === 'pdf' ? '📄' : node.kind === 'folder' ? '📁' : '⚡';
  return (
    <View>
      <Pressable
        onPress={() => (isFolder ? setOpen(!open) : onOpen(node))}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          paddingVertical: 12,
          paddingRight: space.lg,
          paddingLeft: space.lg + depth * 16,
          backgroundColor: pressed ? colors.cardAlt : node.match ? '#2A2410' : colors.card,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        })}
      >
        <Text style={{ color: isFolder ? colors.muted : colors.accent, width: 22, fontSize: 14 }}>{icon}</Text>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontSize: 15, fontWeight: isFolder ? '700' : '500' }}>{node.title}</Text>
          {node.match || node.note ? (
            <Text style={{ color: colors.accent, fontSize: 12, marginTop: 2 }}>
              {[node.match ? 'Matches this car' : '', node.note ?? ''].filter(Boolean).join(' · ')}
            </Text>
          ) : null}
        </View>
        {!isFolder && <Text style={{ color: colors.muted, fontSize: 20 }}>›</Text>}
      </Pressable>
      {isFolder && open && <Tree nodes={node.children!} onOpen={onOpen} depth={depth + 1} />}
    </View>
  );
}

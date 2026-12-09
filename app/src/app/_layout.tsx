import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';

import { DB_NAME, migrate } from '../lib/db';
import { colors } from '../lib/theme';

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName={DB_NAME} onInit={migrate}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.card },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'AutoTech Data' }} />
        <Stack.Screen name="browse/index" options={{ title: 'Choose make' }} />
        <Stack.Screen name="browse/models" options={{ title: 'Choose model' }} />
        <Stack.Screen name="browse/years" options={{ title: 'Choose year' }} />
        <Stack.Screen name="vin" options={{ title: 'Decode VIN' }} />
        <Stack.Screen name="vehicle/[id]" options={{ title: 'Vehicle' }} />
        <Stack.Screen name="dtc" options={{ title: 'Trouble codes' }} />
        <Stack.Screen name="viewer" options={{ title: 'Viewer' }} />
        <Stack.Screen name="web" options={{ title: 'Website' }} />
        <Stack.Screen name="ewd" options={{ title: 'Factory wiring' }} />
        <Stack.Screen name="note" options={{ title: 'Note' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="wiring" options={{ title: 'Wiring' }} />
        <Stack.Screen name="jdm" options={{ title: 'JDM FSM' }} />
        <Stack.Screen name="pdf" options={{ title: 'PDF' }} />
        <Stack.Screen name="iveco-manual" options={{ title: 'Iveco manuals' }} />
      </Stack>
    </SQLiteProvider>
  );
}

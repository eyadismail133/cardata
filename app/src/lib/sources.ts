import Storage from 'expo-sqlite/kv-store';

/**
 * Manual sites the app reads its data from (shown natively, never as web pages).
 * Their domains change often, so base URLs are editable in Settings.
 */
export const DEFAULT_BASES = {
  lemon: 'https://lemon-manuals.la',
  jdmfsm: 'https://jdmfsm.info',
};
export type SourceKey = keyof typeof DEFAULT_BASES;

export async function getBases(): Promise<Record<SourceKey, string>> {
  const raw = await Storage.getItem('sources:bases');
  return { ...DEFAULT_BASES, ...(raw ? JSON.parse(raw) : {}) };
}

export async function setBases(b: Record<SourceKey, string>) {
  const clean = Object.fromEntries(
    Object.entries(b).map(([k, v]) => [k, v.trim().replace(/\/+$/, '')]),
  );
  await Storage.setItem('sources:bases', JSON.stringify(clean));
}

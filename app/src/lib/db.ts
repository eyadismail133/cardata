import type { SQLiteDatabase } from 'expo-sqlite';

export const DB_NAME = 'autotech.db';

export type Vehicle = {
  id: number;
  make: string;
  model: string;
  year: number;
  engine: string | null;
  vin: string | null;
  created_at: number;
  wiring_variant: string | null; // LEMON manual URL chosen for this car
  wiring_variant_name: string | null;
};

export const DOC_CATEGORIES = [
  { key: 'wiring', label: 'Wiring diagrams' },
  { key: 'connector', label: 'Connectors & pinouts' },
  { key: 'fuse', label: 'Fuses & relays' },
  { key: 'location', label: 'Component locations' },
  { key: 'dtc', label: 'Diagnostics / DTC' },
  { key: 'procedure', label: 'Repair procedures' },
  { key: 'spec', label: 'Specs & capacities' },
  { key: 'manual', label: 'Full manuals' },
  { key: 'other', label: 'Other' },
] as const;

export type DocCategory = (typeof DOC_CATEGORIES)[number]['key'];
export type DocKind = 'pdf' | 'image' | 'html' | 'folder' | 'other';

export type Doc = {
  id: number;
  vehicle_id: number;
  title: string;
  category: DocCategory;
  kind: DocKind;
  path: string; // file:// uri (for folder: uri of entry html)
  size: number | null;
  source_url: string | null;
  created_at: number;
};

export type Note = {
  id: number;
  vehicle_id: number;
  title: string;
  body: string;
  updated_at: number;
};

export async function migrate(db: SQLiteDatabase) {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS vehicles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      make TEXT NOT NULL,
      model TEXT NOT NULL,
      year INTEGER NOT NULL,
      engine TEXT,
      vin TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS docs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vehicle_id INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      kind TEXT NOT NULL,
      path TEXT NOT NULL,
      size INTEGER,
      source_url TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS docs_vehicle ON docs(vehicle_id);
    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vehicle_id INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);
  const v = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((v?.user_version ?? 0) < 1) {
    await db.execAsync(`
      ALTER TABLE vehicles ADD COLUMN wiring_variant TEXT;
      ALTER TABLE vehicles ADD COLUMN wiring_variant_name TEXT;
      PRAGMA user_version = 1;
    `);
  }
}

export function vehicleLabel(v: Pick<Vehicle, 'make' | 'model' | 'year' | 'engine'>) {
  return `${v.year} ${v.make} ${v.model}${v.engine ? ` · ${v.engine}` : ''}`;
}

/** Finds an existing garage entry or creates one; returns its id. */
export async function upsertVehicle(
  db: SQLiteDatabase,
  v: { make: string; model: string; year: number; engine?: string | null; vin?: string | null },
): Promise<number> {
  const engine = v.engine?.trim() || null;
  const existing = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM vehicles WHERE make = ? AND model = ? AND year = ? AND IFNULL(engine, \'\') = ?',
    v.make, v.model, v.year, engine ?? '',
  );
  if (existing) {
    if (v.vin) await db.runAsync('UPDATE vehicles SET vin = ? WHERE id = ?', v.vin, existing.id);
    return existing.id;
  }
  const r = await db.runAsync(
    'INSERT INTO vehicles (make, model, year, engine, vin, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    v.make, v.model, v.year, engine, v.vin ?? null, Date.now(),
  );
  return r.lastInsertRowId;
}

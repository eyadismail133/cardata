import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';
import { unzip } from 'react-native-zip-archive';

import type { Doc, DocCategory, DocKind } from './db';

/** Everything the user saves lives here, on the phone, independent of any website. */
function vehicleDir(vehicleId: number) {
  const dir = new Directory(Paths.document, 'library', `v${vehicleId}`);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

export function kindOf(name: string, mime?: string | null): DocKind | 'zip' {
  const n = name.toLowerCase();
  if (n.endsWith('.zip') || mime === 'application/zip') return 'zip';
  if (n.endsWith('.pdf') || mime === 'application/pdf') return 'pdf';
  if (/\.(png|jpe?g|gif|webp|bmp|svg)$/.test(n) || mime?.startsWith('image/')) return 'image';
  if (/\.html?$/.test(n) || mime === 'text/html') return 'html';
  return 'other';
}

function safeName(name: string) {
  const clean = name.replace(/[\\/:*?"<>|]+/g, '_').slice(-120) || 'file';
  return `${Date.now().toString(36)}_${clean}`;
}

function toPath(uri: string) {
  return decodeURIComponent(uri.replace(/^file:\/\//, ''));
}

async function insertDoc(
  db: SQLiteDatabase,
  d: Omit<Doc, 'id' | 'created_at'>,
) {
  await db.runAsync(
    `INSERT INTO docs (vehicle_id, title, category, kind, path, size, source_url, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    d.vehicle_id, d.title, d.category, d.kind, d.path, d.size, d.source_url, Date.now(),
  );
}

function walk(dir: Directory): File[] {
  const out: File[] = [];
  for (const item of dir.list()) {
    if (item instanceof Directory) out.push(...walk(item));
    else out.push(item);
  }
  return out;
}

/**
 * Registers a file that is already inside the vehicle folder.
 * Zip archives are extracted: an archive with HTML pages becomes one browsable
 * "folder" entry, otherwise every PDF / image inside becomes its own entry.
 */
async function register(
  db: SQLiteDatabase,
  vehicleId: number,
  file: File,
  title: string,
  category: DocCategory,
  sourceUrl: string | null,
): Promise<number> {
  const kind = kindOf(file.name, file.type);
  if (kind !== 'zip') {
    await insertDoc(db, {
      vehicle_id: vehicleId, title, category, kind,
      path: file.uri, size: file.size ?? null, source_url: sourceUrl,
    });
    return 1;
  }

  const target = new Directory(vehicleDir(vehicleId), file.name.replace(/\.zip$/i, ''));
  target.create({ intermediates: true, idempotent: true });
  await unzip(toPath(file.uri), toPath(target.uri));
  file.delete();

  const files = walk(target);
  const htmls = files.filter((f) => kindOf(f.name) === 'html');
  if (htmls.length) {
    const entry =
      htmls.find((f) => /^index\.html?$/i.test(f.name)) ??
      htmls.sort((a, b) => a.uri.length - b.uri.length)[0];
    await insertDoc(db, {
      vehicle_id: vehicleId, title, category, kind: 'folder',
      path: entry.uri, size: null, source_url: sourceUrl,
    });
    return 1;
  }
  let n = 0;
  for (const f of files) {
    const k = kindOf(f.name);
    if (k === 'pdf' || k === 'image') {
      await insertDoc(db, {
        vehicle_id: vehicleId, title: `${title} – ${f.name}`, category, kind: k,
        path: f.uri, size: f.size ?? null, source_url: sourceUrl,
      });
      n++;
    }
  }
  return n;
}

/** Pick files from the phone (PDF, images, HTML, ZIP) and copy them into the car's library. */
export async function importFromDevice(
  db: SQLiteDatabase,
  vehicleId: number,
  category: DocCategory,
): Promise<number> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/*', 'application/zip', 'text/html'],
    multiple: true,
    copyToCacheDirectory: true,
  });
  if (res.canceled) return 0;
  let n = 0;
  for (const a of res.assets) {
    const dest = new File(vehicleDir(vehicleId), safeName(a.name));
    await new File(a.uri).copy(dest);
    n += await register(db, vehicleId, dest, a.name.replace(/\.[^.]+$/, ''), category, null);
  }
  return n;
}

/** Download one file the user chose in the in-app browser into the car's library. */
export async function downloadToLibrary(
  db: SQLiteDatabase,
  vehicleId: number,
  url: string,
  title: string,
  category: DocCategory,
): Promise<number> {
  const urlName = decodeURIComponent(url.split('?')[0].split('/').pop() || 'download');
  const dest = new File(vehicleDir(vehicleId), safeName(urlName));
  // Same network client that reads the manual pages (the native downloader failed on some phones),
  // with one retry and a readable error.
  let bytes: ArrayBuffer | null = null;
  let lastError = '';
  for (let i = 0; i < 2 && !bytes; i++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(res.status === 404 ? 'File not found on the source' : `Server answered ${res.status}`);
      bytes = await res.arrayBuffer();
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
    }
  }
  if (!bytes) throw new Error(`${lastError || 'No connection'}. Check the internet and try again.`);
  if (!bytes.byteLength) throw new Error('The source sent an empty file.');
  dest.create({ overwrite: true });
  await dest.write(new Uint8Array(bytes));
  return register(db, vehicleId, dest, title, category, url);
}

/**
 * Gets a PDF for this car: reuses the copy already on the phone (offline),
 * otherwise downloads it into the car's library under `category`.
 */
export async function getOrDownloadPdf(
  db: SQLiteDatabase,
  vehicleId: number,
  url: string,
  title: string,
  category: DocCategory = 'wiring',
): Promise<Doc> {
  const have = await db.getFirstAsync<Doc>(
    'SELECT * FROM docs WHERE vehicle_id = ? AND source_url = ? ORDER BY id DESC LIMIT 1', vehicleId, url,
  );
  if (have && new File(have.path).exists) return have;
  await downloadToLibrary(db, vehicleId, url, title, category);
  const doc = await db.getFirstAsync<Doc>(
    'SELECT * FROM docs WHERE vehicle_id = ? AND source_url = ? ORDER BY id DESC LIMIT 1', vehicleId, url,
  );
  if (!doc) throw new Error('Download failed');
  return doc;
}

export async function deleteDoc(db: SQLiteDatabase, doc: Doc) {
  try {
    if (doc.kind === 'folder') {
      // entry html lives somewhere inside the extracted archive folder: remove that folder
      const root = vehicleDir(doc.vehicle_id).uri;
      const rel = doc.path.slice(root.length).split('/').filter(Boolean)[0];
      if (rel) new Directory(vehicleDir(doc.vehicle_id), rel).delete();
    } else {
      const f = new File(doc.path);
      if (f.exists) f.delete();
    }
  } catch {
    // file already gone: still remove the record
  }
  await db.runAsync('DELETE FROM docs WHERE id = ?', doc.id);
}

export function deleteVehicleFiles(vehicleId: number) {
  const dir = new Directory(Paths.document, 'library', `v${vehicleId}`);
  if (dir.exists) dir.delete();
}

/** Opens a PDF in the phone's PDF viewer. */
export async function openExternally(doc: Doc) {
  if (Platform.OS === 'web') return;
  const f = new File(doc.path);
  await File.preview(f);
}

export function formatSize(bytes: number | null) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
/** Save the HTML snapshot of the page the user is viewing (images inlined). */
export async function savePageSnapshot(
  db: SQLiteDatabase,
  vehicleId: number,
  html: string,
  title: string,
  category: DocCategory,
  sourceUrl: string,
) {
  const dest = new File(vehicleDir(vehicleId), safeName(`${title}.html`));
  dest.create();
  dest.write(html);
  await insertDoc(db, {
    vehicle_id: vehicleId, title, category, kind: 'html',
    path: dest.uri, size: dest.size ?? null, source_url: sourceUrl,
  });
}

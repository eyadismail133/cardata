import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';

import { DailyE4 } from './daily-e4';
import { Tector } from './tector';
import type { ManualCategory, ManualData } from './types';

export type { ManualCategory, ManualData, ManualItem } from './types';

/**
 * Iveco factory repair manuals bundled with the app: only the electrical pages (wiring cards,
 * connectors, pin-outs, control units, engine electronics). Built by scripts/extract-iveco-manual.py.
 */
export type IvecoManual = {
  id: string;
  title: string;
  /** Model years / engines it covers, shown under the title. */
  covers: string;
  print: string;
  /** Matches the vehicle's model and year, to show "✓ your model". */
  fits: (model: string, year: number) => boolean;
  data: ManualData;
  asset: number;
};

export const IVECO_MANUALS: IvecoManual[] = [
  {
    id: 'daily-e4',
    title: 'Iveco Daily Euro 4',
    covers: '2006–2011 · F1A 2.3 and F1C 3.0 engines · Body Computer, EDC 16, tachograph, wiring cards',
    print: 'Print 603.93.651, March 2006',
    fits: (model, year) => /daily/i.test(model) && year >= 2006 && year <= 2011,
    data: DailyE4,
    asset: require('../../../assets/iveco/daily-e4.pdf'),
  },
  {
    id: 'tector',
    title: 'Iveco Eurocargo Tector 6–10 t',
    covers: 'Body Controller, EDC 7 ECU, tachograph, 34 wiring cards, connectors',
    print: 'Print 603.93.381, October 2004',
    fits: (model) => /tector|eurocargo|ml\d/i.test(model),
    data: Tector,
    asset: require('../../../assets/iveco/tector.pdf'),
  },
];

export function ivecoManual(id: string) {
  return IVECO_MANUALS.find((m) => m.id === id);
}

const PDF_VERSION = '1';

/** Copies a bundled manual PDF to app storage once (the asset cache can be cleared by the OS). */
export async function manualPdfUri(manual: IvecoManual): Promise<string> {
  const dir = new Directory(Paths.document, 'iveco', manual.id);
  const target = new File(dir, `v${PDF_VERSION}.pdf`);
  if (target.exists && (target.size ?? 0) > 0) return target.uri;
  if (dir.exists) dir.delete();
  dir.create({ intermediates: true, idempotent: true });
  const asset = await Asset.fromModule(manual.asset).downloadAsync();
  if (!asset.localUri) throw new Error('The bundled manual could not be read');
  new File(asset.localUri).copy(target);
  return target.uri;
}

export type SearchHit =
  | { kind: 'code'; code: string; description: string; pages: number[] }
  | { kind: 'page'; page: number; title: string; category: ManualCategory; snippet: string };

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ');

/** Component codes (85157), connector names (STY13), pin functions and any word on the kept pages. */
export function searchManual(data: ManualData, query: string, limit = 60): SearchHit[] {
  const q = norm(query.trim());
  if (q.length < 2) return [];
  const words = q.split(' ').filter(Boolean);
  const titleOf = new Map<number, { title: string; category: ManualCategory }>();
  for (const c of data.categories) for (const i of c.items) if (!titleOf.has(i.p)) titleOf.set(i.p, { title: i.t, category: c });
  const pagesWith = (term: string) => data.text.filter((t) => norm(t.x).includes(term)).map((t) => t.p);

  const codes: SearchHit[] = data.codes
    .filter((c) => words.every((w) => norm(`${c.c} ${c.d}`).includes(w)))
    .slice(0, 15)
    .map((c) => ({ kind: 'code', code: c.c, description: c.d, pages: pagesWith(c.c.toLowerCase()) }));

  const pages: (SearchHit & { kind: 'page' })[] = [];
  for (const t of data.text) {
    const info = titleOf.get(t.p);
    if (!info) continue;
    if (!words.every((w) => norm(`${info.title} ${t.x}`).includes(w))) continue;
    const at = norm(t.x).indexOf(words[0]);
    const snippet = at < 0 ? '' : `${at > 40 ? '…' : ''}${t.x.slice(Math.max(0, at - 40), at + 80).trim()}…`;
    pages.push({ kind: 'page', page: t.p, title: info.title, category: info.category, snippet });
    if (pages.length >= limit) break;
  }
  // pages whose title matches come first
  const inTitle = (h: { title: string }) => Number(norm(h.title).includes(words[0]));
  pages.sort((a, b) => inTitle(b) - inTitle(a));
  return [...codes, ...pages];
}

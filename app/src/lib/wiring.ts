import { Directory, File, Paths } from 'expo-file-system';
import Storage from 'expo-sqlite/kv-store';

import { find, findAll, hasClass, parseHtml, resolveUrl, textOf, type HNode } from './html';
import { getBases } from './sources';

/**
 * Wiring diagrams, loaded on demand when the user opens them and kept on the
 * phone afterwards (offline). Sources, in order of preference:
 *  1. LEMON Manuals (contains CHARM): parsed and shown natively.
 *  2. JDM FSM: directory of factory manuals, browsed natively; manuals open in-app.
 *  3. Kolhosniki: interactive viewer, shown in the in-app browser.
 */

export type TreeNode = {
  title: string;
  url?: string;
  children?: TreeNode[];
  kind?: 'page' | 'web' | 'pdf' | 'file' | 'folder';
  match?: boolean; // best match for the selected car
  note?: string;
};

export type Block =
  | { type: 'h'; text: string }
  | { type: 'text'; text: string }
  | { type: 'img'; src: string; svg: boolean };

export type DiagramPage = { url: string; title: string; blocks: Block[]; tree: TreeNode[]; related: TreeNode[] };

export type Variant = { name: string; url: string; db: string; match: boolean };

export const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Export-market model name → US-market name used by LEMON (same platform & wiring family). */
const MODEL_ALIASES: Record<string, string> = {
  SUNNY: 'Versa', TIIDA: 'Versa', XTRAIL: 'Rogue', QASHQAI: 'Rogue Sport',
  PAJERO: 'Montero', PAJEROSPORT: 'Montero Sport', LANCEREX: 'Lancer', ASX: 'Outlander Sport',
  AVANTE: 'Elantra', CERATO: 'Forte', VITZ: 'Yaris', JAZZ: 'Fit',
};

// ---------- network + cache ----------

/** GET a page; a timeout or network error is retried once (manual servers are often slow). */
export async function fetchText(url: string, timeoutMs = 45000): Promise<string> {
  try {
    return await fetchOnce(url, timeoutMs);
  } catch (e) {
    if (e instanceof Error && /Not found|HTTP 4/.test(e.message)) throw e;
    return fetchOnce(url, timeoutMs * 1.5);
  }
}

async function fetchOnce(url: string, timeoutMs: number): Promise<string> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) throw new Error(res.status === 404 ? 'Not found on this source' : `HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(t);
  }
}

/** Cache-first: manuals don't change, and this makes visited pages work offline. */
export async function cachedJson<T>(key: string, load: () => Promise<T>, refresh = false): Promise<T> {
  if (!refresh) {
    const hit = await Storage.getItem(key);
    if (hit) return JSON.parse(hit) as T;
  }
  const data = await load();
  await Storage.setItem(key, JSON.stringify(data));
  return data;
}

function mainOf(root: HNode) {
  return find(root, (n) => hasClass(n, 'main')) ?? root;
}

// ---------- LEMON ----------

async function lemonBase() {
  return (await getBases()).lemon;
}

async function lemonMakeFolder(make: string): Promise<string | null> {
  const base = await lemonBase();
  const makes = await cachedJson(`lemon:makes:${base}`, async () => {
    const root = mainOf(parseHtml(await fetchText(`${base}/`)));
    return findAll(root, (n) => n.tag === 'a' && !!n.attrs.href && /^[^/?#][^/]*\/$/.test(n.attrs.href)).map(
      (a) => decodeURIComponent(a.attrs.href.slice(0, -1)),
    );
  });
  const want = norm(make);
  const alias = MAKE_FOLDERS[want];
  return (
    (alias && makes.find((m) => norm(m) === norm(alias))) ||
    makes.find((m) => norm(m) === want) ||
    makes.find((m) => want.startsWith(norm(m)) || norm(m).startsWith(want)) ||
    null
  );
}

/** LEMON folder for makes it files under a combined name. */
const MAKE_FOLDERS: Record<string, string> = {
  RAM: 'Dodge and Ram',
  DODGE: 'Dodge and Ram',
  NISSAN: 'Nissan-Datsun',
  DATSUN: 'Nissan-Datsun',
};

/** All manual variants for make/year; those matching the model (and engine) are flagged. */
export async function lemonVariants(make: string, year: number, model: string, engine?: string | null) {
  const base = await lemonBase();
  const folder = await lemonMakeFolder(make);
  if (!folder) throw new Error(`${make} is not on LEMON`);
  const all = await cachedJson(`lemon:variants:${base}:${folder}:${year}`, async () => {
    const yearUrl = `${base}/${encodeURIComponent(folder)}/${year}/`;
    const root = mainOf(parseHtml(await fetchText(yearUrl)));
    const out: { name: string; url: string; db: string }[] = [];
    let db = '';
    const walk = (n: HNode) => {
      if (/^h[1-4]$/.test(n.tag)) {
        const t = textOf(n);
        const m = t.match(/Database:\s*(\w+)/i);
        if (m) db = m[1].toUpperCase();
      }
      if (n.tag === 'a' && n.attrs.href && n.attrs.href.includes(`/${year}/`)) {
        const seg = n.attrs.href.split('/').filter(Boolean).pop() ?? '';
        out.push({ name: decodeURIComponent(seg), url: resolveUrl(yearUrl, n.attrs.href), db });
      }
      n.children.forEach(walk);
    };
    walk(root);
    return out;
  });
  // Strict: the model starts the name, or follows only the make ("RAM 1500 Truck…" for model "1500").
  // Loose fallback: the model appears anywhere (old behaviour).
  const prefixes = new Set(['', norm(make), ...(MAKE_FOLDERS[norm(make)] ?? '').split(/\s+/).map(norm)]);
  const byName = (name: string) => {
    const m = norm(name);
    const strict = all.filter((v) => modelRest(v.name, name, prefixes) !== null);
    return strict.length ? strict : all.filter((v) => norm(v.name).startsWith(m) || (m.length > 3 && norm(v.name).includes(m)));
  };
  let forModel = byName(model);
  // Middle-East / export names → the US name LEMON uses
  let alias: string | null = null;
  if (!forModel.length && MODEL_ALIASES[norm(model)]) {
    alias = MODEL_ALIASES[norm(model)];
    forModel = byName(alias);
  }
  const wanted = alias ?? model;
  const list: Variant[] = (forModel.length ? forModel : all)
    .map((v) => ({ v, score: forModel.length ? variantScore(v, wanted, year, engine, prefixes) : 0 }))
    .sort((a, b) => b.score - a.score)
    .map(({ v, score }) => ({ ...v, match: score >= 5 }));
  // e.g. Dodge "Ram" covers RAM 1500 / 2500 / 3500: the name alone can't tell which, so let the user pick
  const series = new Set(
    forModel.map((v) => (modelRest(v.name, wanted, prefixes) ?? '').match(/^(\d{3,4})\b/)?.[1]).filter(Boolean),
  );
  // The car's engine is known but no manual name confirms it (e.g. a 1VD-FTV diesel Land Cruiser:
  // LEMON only has the US 5.7L petrol). Don't pretend: let the user choose, and offer factory EWD.
  const { disp, code } = engineFacts(engine);
  const namesShowEngine = forModel.some((v) => /\d\.\dL?\b/i.test(v.name));
  const isDiesel = /DIESEL|D-4D|CRDI|TDI|DCI|FTV|FHV|FTE/i.test(engine ?? '') || /^\d[A-Z]D/.test(code ?? '');
  const engineUnconfirmed =
    !!(disp || code) &&
    forModel.length > 0 &&
    (namesShowEngine ? !forModel.some((v) => engineMatches(v.name, engine)) : isDiesel);
  return { variants: list, modelFound: forModel.length > 0, alias, ambiguous: series.size > 1, engineUnconfirmed };
}

/** Displacement of common engine codes, so "1VD-FTV" can be checked against "4.5L" manual names. */
const ENGINE_DISP: Record<string, string> = {
  '1VD': '4.5', '1HZ': '4.2', '1HD': '4.2', '1FZ': '4.5', '1KD': '3.0', '2KD': '2.5', '1GD': '2.8', '2GD': '2.4',
  '1KZ': '3.0', '1TR': '2.0', '2TR': '2.7', '1GR': '4.0', '2GR': '3.5', '1UR': '4.6', '3UR': '5.7', '1UZ': '4.0',
  '2UZ': '4.7', '1AR': '2.7', '2AR': '2.5', '8AR': '2.0', '1AZ': '2.0', '2AZ': '2.4', '1ZZ': '1.8', '1ZR': '1.6',
  '2ZR': '1.8', '3ZR': '2.0', '1NZ': '1.5', '2NZ': '1.3', '1NR': '1.3', '2NR': '1.5', '1KR': '1.0', '5VZ': '3.4',
  '3RZ': '2.7', '2RZ': '2.4', '1MZ': '3.0', '3MZ': '3.3',
};

/** True when the manual's name shows this engine (by code or displacement). */
export function engineMatches(name: string, engine?: string | null) {
  const { disp, code } = engineFacts(engine);
  const n = name.toUpperCase();
  if (code && norm(n).includes(code)) return true;
  return !!disp && new RegExp(`\\b${disp.replace('.', '\\.')}(L|\\b)`).test(n);
}

/** Text after the model in a variant name, or null when the name is another model. */
function modelRest(variant: string, model: string, prefixes: Set<string>): string | null {
  const name = variant.toUpperCase();
  const want = model.toUpperCase().trim();
  let at = -1;
  for (let i = name.indexOf(want); i >= 0; i = name.indexOf(want, i + 1)) {
    const before = name[i - 1];
    const after = name[i + want.length];
    if ((i === 0 || /[\s,(]/.test(before)) && (after === undefined || /[\s,(/-]/.test(after))) {
      at = i;
      break;
    }
  }
  if (at < 0 || !prefixes.has(norm(name.slice(0, at)))) return null;
  return name.slice(at + want.length).trim().replace(/^[,\s]+/, '');
}

const TRIM_WORDS = new Set(['TRUCK', 'CHASSIS', 'BASE', 'SPORT', 'LIMITED', 'PREMIUM', 'TOURING', 'PLATINUM', 'LUXURY', 'PLUS', 'STANDARD', 'AUTOMATIC', 'GRANDE', 'SPECIAL']);

/** Engine facts from the car's engine text, e.g. "2.5L 2AR-FE" → { disp: "2.5", code: "2ARFE" }. */
export function engineFacts(engine?: string | null) {
  const e = (engine ?? '').toUpperCase();
  const code = e.match(/\b(\d?[A-Z]{1,3}\d{0,3}-?[A-Z]{1,4}\d?)\b/)?.[1]?.replace('-', '') ?? null;
  const disp = e.match(/(\d\.\d)\s*L?/)?.[1] ?? (code ? ENGINE_DISP[code.slice(0, 3)] : undefined) ?? null;
  return { disp, code: code && code.length >= 3 ? code : null };
}

/**
 * How well a LEMON/CHARM manual variant fits the car. Trims (L, LE, SE…) share the
 * same wiring, so only engine, hybrid and "a different model with the same prefix"
 * (Camry vs Camry Solara) really matter.
 */
function variantScore(
  v: { name: string; db: string },
  model: string,
  year: number,
  engine?: string | null,
  prefixes: Set<string> = new Set(['']),
) {
  const name = v.name.toUpperCase();
  const rest = modelRest(v.name, model, prefixes) ?? name.slice(model.length).trim().replace(/^[,\s]+/, '');
  const firstWord = rest.split(/[\s,(]/)[0] ?? '';
  const carHybrid = /HYBRID/i.test(model) || /HYBRID|HV\b/i.test(engine ?? '');
  let score = 0;
  if (engineMatches(name, engine)) score += 6;
  if (/HYBRID/.test(name) !== carHybrid) score -= 10;
  if (/^[A-Z]{4,}$/.test(firstWord) && !TRIM_WORDS.has(firstWord) && firstWord !== 'HYBRID') score -= 8; // another model
  if (v.db === 'CHARM' && year <= 2011) score += 2; // OEM-style diagrams
  if (v.db === 'LEMON' && year > 2011) score += 1;
  return score;
}

/** Picks the manual automatically when the model was found; null means the user must choose. */
export function bestVariant(r: {
  variants: Variant[];
  modelFound: boolean;
  ambiguous?: boolean;
  engineUnconfirmed?: boolean;
}): Variant | null {
  return r.modelFound && !r.ambiguous && !r.engineUnconfirmed && r.variants.length ? r.variants[0] : null;
}

function ulToTree(ul: HNode, pageUrl: string): TreeNode[] {
  const out: TreeNode[] = [];
  for (const li of ul.children.filter((c) => c.tag === 'li')) {
    const a = li.children.find((c) => c.tag === 'a');
    const sub = li.children.find((c) => c.tag === 'ul');
    const title = (a ? textOf(a) : textOf(li)).trim();
    if (!title) continue;
    if (sub) out.push({ title, kind: 'folder', children: ulToTree(sub, pageUrl) });
    else if (a?.attrs.href) out.push({ title, kind: 'page', url: resolveUrl(pageUrl, a.attrs.href) });
  }
  return out;
}

function leaves(nodes: TreeNode[], out: TreeNode[] = []) {
  for (const n of nodes) {
    if (n.children) leaves(n.children, out);
    else out.push(n);
  }
  return out;
}

/**
 * What the Wiring tab shows for one manual:
 *  - systems: the list of system diagrams (A/C, ABS, Engine, Starting/Charging…), opened directly
 *  - extras:  connector views, component / fuse & relay locations, abbreviations
 */
export type WiringHome = { systems: TreeNode[]; extras: TreeNode[] };

const isNoise = (t: string) => /^Using .*Wiring Diagrams$/i.test(t) || /^Diagram Information/i.test(t);

/** Keeps only the engine sub-folders that fit this car (e.g. "2.5L" but not "3.5L" / "2.5L Hybrid"). */
function forEngine(nodes: TreeNode[], engine: string | null | undefined, hybrid: boolean): TreeNode[] {
  const { disp } = engineFacts(engine);
  return nodes
    .filter((n) => !isNoise(n.title))
    .map((n) => {
      if (!n.children) return n;
      const kids = forEngine(n.children, engine, hybrid);
      const engineKids = kids.filter((k) => /^\d\.\dL/.test(k.title));
      if (engineKids.length === kids.length && kids.length > 1) {
        const fit = kids.filter(
          (k) => (!disp || k.title.startsWith(`${disp}L`)) && /hybrid/i.test(k.title) === hybrid,
        );
        // exactly one engine fits → open it directly, no extra tap
        if (fit.length === 1) return { ...fit[0], title: n.title, note: fit[0].title };
        if (fit.length > 1) return { ...n, children: fit };
      }
      return { ...n, children: kids };
    });
}

export async function lemonWiringHome(
  variantUrl: string,
  car: { model: string; engine?: string | null },
  refresh = false,
): Promise<WiringHome> {
  const raw = await cachedJson<WiringHome>(
    `lemon:wiringHome2:${variantUrl}`,
    async () => {
      const tree = await manualTree(`${variantUrl}Repair%20and%20Diagnosis/`, refresh);

      // CHARM layout: Diagrams > Electrical Diagrams (system folders) / Connector Views / Components…
      const diagrams = tree.find((n) => n.title === 'Diagrams' && n.children);
      const charmSystems = diagrams?.children?.find((n) => n.title === 'Electrical Diagrams');
      if (diagrams && charmSystems?.children) {
        const pick = (t: string, label: string) => {
          const n = diagrams.children!.find((c) => c.title === t);
          return n ? { ...n, title: label } : null;
        };
        return {
          systems: charmSystems.children,
          extras: [
            pick('Connector Views', 'Connector views'),
            pick('Components', 'Component locations'),
            pick('Grounds', 'Ground points'),
          ].filter(Boolean) as TreeNode[],
        };
      }

      // LEMON layout: "System Wiring Diagrams" page lists every system
      const all = leaves(tree);
      const swd = all.find((n) => /^System Wiring Diagrams$/i.test(n.title));
      const systems = swd?.url ? (await getDiagramPage(swd.url, refresh)).tree : [];
      const wanted: [RegExp, string][] = [
        [/Connector End Views/i, 'Connector views'],
        [/^Electrical Component Locations$/i, 'Component locations'],
        [/Fuse\/Relay Locations|Fuse.*Relay.*Locations/i, 'Fuse & relay locations'],
        [/OEM Overall Electrical Wiring Diagram/i, 'OEM overall wiring diagram'],
        [/Wiring Diagram Abbreviations$/i, 'Wiring abbreviations'],
      ];
      const extras: TreeNode[] = [];
      for (const [re, label] of wanted) {
        const hits = all.filter((n) => re.test(n.title));
        const seen = new Set<string>();
        for (const h of hits) {
          if (seen.has(h.title)) continue; // same page is linked from several folders
          seen.add(h.title);
          const variant = h.title.match(/\(([^)]*Hybrid[^)]*)\)/i)?.[1];
          extras.push({ ...h, title: variant ? `${label} (${variant})` : label });
        }
      }
      if (!systems.length && !extras.length) {
        return { systems: all.filter((n) => /wiring|electrical diagram/i.test(n.title)).slice(0, 40), extras: [] };
      }
      return { systems, extras };
    },
    refresh,
  );
  const hybrid = /hybrid/i.test(car.model) || /hybrid/i.test(car.engine ?? '');
  return {
    systems: forEngine(raw.systems, car.engine, hybrid),
    // "(Except Hybrid)" vs "(Hybrid)" connector views: keep the one for this car
    extras: raw.extras
      .filter((n) => {
        const m = n.title.match(/\(([^)]*)\)$/);
        if (!m) return true;
        return /except hybrid/i.test(m[1]) ? !hybrid : /hybrid/i.test(m[1]) ? hybrid : true;
      })
      .map((n) => ({ ...n, title: n.title.replace(/\s*\([^)]*hybrid[^)]*\)$/i, '') })),
  };
}

/** The whole "Repair and Diagnosis" tree of one manual (big page: fetched once, then kept). */
async function manualTree(rdUrl: string, refresh = false): Promise<TreeNode[]> {
  return cachedJson(
    `lemon:tree:${rdUrl}`,
    async () => {
      const main = mainOf(parseHtml(await fetchText(rdUrl, 120000)));
      const ul = main.children.find((c) => c.tag === 'ul');
      return ul ? ulToTree(ul, rdUrl) : [];
    },
    refresh,
  );
}

const isHyperlink = (url: string) => /\/hyperlink\//.test(url);

/**
 * Diagram pages link to other parts of the manual as "/hyperlink/<manual>/Repair and Diagnosis/<Section>".
 * The site answers those with the whole manual, so find the section in the manual's tree here instead.
 */
async function resolveHyperlink(url: string, refresh: boolean): Promise<DiagramPage> {
  const clean = url.replace('/hyperlink/', '/').replace(/\/?$/, '/');
  const i = clean.indexOf('Repair%20and%20Diagnosis/');
  if (i < 0) throw new Error('Link points outside this manual');
  const rdUrl = clean.slice(0, i + 'Repair%20and%20Diagnosis/'.length);
  const want = clean
    .slice(rdUrl.length)
    .split('/')
    .filter(Boolean)
    .map((p) => decodeURIComponent(p).toLowerCase());
  const tree = await manualTree(rdUrl, refresh);
  // 1) follow the exact path from the top; 2) otherwise the shallowest node with that title
  let level: TreeNode[] | undefined = tree;
  let hit: TreeNode | undefined;
  for (const part of want) {
    hit = level?.find((n) => n.title.toLowerCase() === part);
    level = hit?.children;
    if (!hit) break;
  }
  if (!hit && want.length) {
    const last = want[want.length - 1];
    const queue: TreeNode[] = [...tree];
    while (queue.length && !hit) {
      const n = queue.shift()!;
      if (n.title.toLowerCase() === last) hit = n;
      else if (n.children) queue.push(...n.children);
    }
  }
  if (!hit) throw new Error('This section is not in the manual');
  if (hit.url && !hit.children) return getDiagramPage(hit.url, refresh);
  return { url, title: hit.title, blocks: [], tree: hit.children ?? [], related: [] };
}

/** One page of a LEMON manual: diagram images + any sub-links. */
export async function getDiagramPage(url: string, refresh = false): Promise<DiagramPage> {
  if (isHyperlink(url)) return resolveHyperlink(url, refresh);
  return cachedJson(
    `lemon:page:${url}`,
    async () => {
      const main = mainOf(parseHtml(await fetchText(url, 60000)));
      const title = textOf(find(main, (n) => n.tag === 'h1') ?? main).trim() || 'Diagram';
      const blocks: Block[] = [];
      const tree: TreeNode[] = [];
      const related: TreeNode[] = [];
      const walk = (n: HNode) => {
        if (n.tag === 'ul') {
          tree.push(...ulToTree(n, url));
          return;
        }
        if (n.tag === 'h1') return;
        if (/^h[2-4]$/.test(n.tag)) {
          blocks.push({ type: 'h', text: textOf(n).trim() });
          return;
        }
        if (n.tag === 'img' && n.attrs.src) {
          const svg = /svg/i.test(n.attrs.type ?? '') || hasClass(n, 'clsArticleSvg');
          blocks.push({ type: 'img', src: resolveUrl(url, n.attrs.src), svg });
          return;
        }
        if (n.tag === 'a' && n.attrs.href) {
          related.push({ title: textOf(n).trim(), url: resolveUrl(url, n.attrs.href), kind: 'page' });
          return;
        }
        if (n.tag === 'button' || hasClass(n, 'imageCourtesyNote')) return;
        if (hasClass(n, 'imageCaption')) {
          blocks.push({ type: 'h', text: textOf(n).trim() });
          return;
        }
        if (n.tag === '#text') {
          const t = (n.text ?? '').replace(/\s+/g, ' ').trim();
          if (t.length > 1 && !/^(Expand All|Collapse All)/.test(t)) {
            const last = blocks[blocks.length - 1];
            if (last?.type === 'text') last.text += ` ${t}`;
            else blocks.push({ type: 'text', text: t });
          }
          return;
        }
        n.children.forEach(walk);
      };
      main.children.forEach(walk);
      const sameSite = (u: string) => u.split('/')[2] === url.split('/')[2];
      return {
        url,
        title,
        blocks,
        tree,
        // only links into the manual itself: no "About" page, no other websites
        related: related.filter(
          (r) => r.title && r.url && sameSite(r.url) && !/view "full tree"/i.test(r.title) && !/\/about\.html$/.test(r.url),
        ),
      };
    },
    refresh,
  );
}

// ---------- offline image store ----------

function hash(s: string) {
  let h1 = 5381;
  let h2 = 52711;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = (h1 * 33) ^ c;
    h2 = (h2 * 33) ^ c;
  }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
}

function imageDir() {
  const d = new Directory(Paths.document, 'wiring');
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

export async function localImage(url: string): Promise<string | null> {
  const p = await Storage.getItem(`img:${url}`);
  if (p && new File(p).exists) return p;
  return null;
}

/** Downloads one diagram image to the phone; returns the local uri. */
export async function storeImage(url: string): Promise<string> {
  const have = await localImage(url);
  if (have) return have;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const type = res.headers.get('content-type') ?? '';
  const ext = type.includes('svg') ? 'svg' : type.includes('png') ? 'png' : type.includes('gif') ? 'gif' : 'jpg';
  const f = new File(imageDir(), `${hash(url)}.${ext}`);
  if (f.exists) f.delete();
  f.create();
  f.write(new Uint8Array(await res.arrayBuffer()));
  await Storage.setItem(`img:${url}`, f.uri);
  return f.uri;
}

// ---------- saved (offline) diagram index per vehicle ----------

export type SavedDiagram = { url: string; title: string; images: number; savedAt: number };

export async function listSaved(vehicleId: number): Promise<SavedDiagram[]> {
  const raw = await Storage.getItem(`saved:${vehicleId}`);
  return raw ? (JSON.parse(raw) as SavedDiagram[]) : [];
}

export async function markSaved(vehicleId: number, d: SavedDiagram) {
  const list = (await listSaved(vehicleId)).filter((x) => x.url !== d.url);
  list.unshift(d);
  await Storage.setItem(`saved:${vehicleId}`, JSON.stringify(list));
}

export async function removeSaved(vehicleId: number, url: string) {
  const list = (await listSaved(vehicleId)).filter((x) => x.url !== url);
  await Storage.setItem(`saved:${vehicleId}`, JSON.stringify(list));
}

// ---------- JDM FSM ----------

const JDM_JAPAN = ['DAIHATSU', 'HONDA', 'INFINITI', 'ISUZU', 'LEXUS', 'MAZDA', 'MITSUBISHI', 'NISSAN', 'SUBARU', 'SUZUKI', 'TOYOTA'];
const JDM_OTHER = ['DAEWOO', 'HYUNDAI', 'JEEP', 'KIA', 'PORSCHE', 'MASERATI'];

export function jdmHasMake(make: string) {
  const m = make.toUpperCase();
  return JDM_JAPAN.includes(m) || JDM_OTHER.includes(m);
}

export function yearRange(title: string): [number, number] | null {
  const m = title.match(/(19|20)(\d{2})\s*-\s*(?:((19|20)\d{2}))?/);
  if (!m) return null;
  const from = Number(m[1] + m[2]);
  const to = m[3] ? Number(m[3]) : 2100;
  return [from, to];
}

/** Parses an Apache-style directory listing into folders / files. */
export async function jdmList(url: string, year?: number): Promise<TreeNode[]> {
  const items = await cachedJson(`jdm:list:${url}`, async () => {
    const root = parseHtml(await fetchText(url));
    const seen = new Set<string>();
    const out: TreeNode[] = [];
    for (const a of findAll(root, (n) => n.tag === 'a' && !!n.attrs.href)) {
      const href = a.attrs.href;
      const title = textOf(a).trim().replace(/\/$/, '');
      if (!title || href.startsWith('/') || href.startsWith('?') || /^https?:|^mailto:/i.test(href)) continue;
      if (/parent directory/i.test(title) || seen.has(href)) continue;
      seen.add(href);
      const abs = resolveUrl(url, href);
      const kind: TreeNode['kind'] = href.endsWith('/')
        ? 'folder'
        : /\.pdf$/i.test(href)
          ? 'pdf'
          : /\.html?$/i.test(href)
            ? 'web'
            : 'file';
      out.push({ title, url: abs, kind });
    }
    return out;
  });
  return items
    .map((n) => {
      const r = yearRange(n.title);
      const wiring = /wiring|ewd|electrical/i.test(n.title);
      const inYear = !!year && !!r && year >= r[0] && year <= r[1];
      return { ...n, match: inYear, note: wiring ? 'Wiring diagram' : undefined };
    })
    .sort((a, b) => Number(!!b.match) * 2 + Number(!!b.note) - (Number(!!a.match) * 2 + Number(!!a.note)));
}

/** Finds the JDM FSM folder for this make + model (or the make folder if no model match). */
export async function jdmModelUrl(make: string, model: string): Promise<{ url: string; exact: boolean }> {
  const base = (await getBases()).jdmfsm;
  const region = JDM_JAPAN.includes(make.toUpperCase()) ? 'Japan' : 'Other';
  const regionUrl = `${base}/Auto/${region}/`;
  const makes = await jdmList(regionUrl);
  const mk = makes.find((n) => norm(n.title) === norm(make));
  if (!mk?.url) throw new Error(`${make} is not on JDM FSM`);
  const models = await jdmList(mk.url);
  const m = norm(model);
  const hit =
    models.find((n) => norm(n.title) === m) ??
    models.find((n) => m.startsWith(norm(n.title)) || norm(n.title).startsWith(m));
  return hit?.url ? { url: hit.url, exact: true } : { url: mk.url, exact: false };
}

/** LEMON's page for this make + year (for opening the website inside the app). */
export async function lemonYearUrl(make: string, year: number): Promise<string> {
  const base = await lemonBase();
  const folder = await lemonMakeFolder(make).catch(() => null);
  return folder ? `${base}/${encodeURIComponent(folder)}/${year}/` : `${base}/`;
}

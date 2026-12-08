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

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Export-market model name → US-market name used by LEMON (same platform & wiring family). */
const MODEL_ALIASES: Record<string, string> = {
  SUNNY: 'Versa', TIIDA: 'Versa', XTRAIL: 'Rogue', QASHQAI: 'Rogue Sport',
  PAJERO: 'Montero', PAJEROSPORT: 'Montero Sport', LANCEREX: 'Lancer', ASX: 'Outlander Sport',
  AVANTE: 'Elantra', CERATO: 'Forte', VITZ: 'Yaris', JAZZ: 'Fit',
};

// ---------- network + cache ----------

async function fetchText(url: string, timeoutMs = 45000): Promise<string> {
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
async function cachedJson<T>(key: string, load: () => Promise<T>, refresh = false): Promise<T> {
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
  return makes.find((m) => norm(m) === want) ?? makes.find((m) => want.startsWith(norm(m)) || norm(m).startsWith(want)) ?? null;
}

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
  const eng = engine ? norm(engine.split(' ').pop() ?? '') : '';
  const byName = (name: string) => {
    const m = norm(name);
    return all.filter((v) => norm(v.name).startsWith(m) || (m.length > 3 && norm(v.name).includes(m)));
  };
  let forModel = byName(model);
  // Middle-East / export names → the US name LEMON uses
  let alias: string | null = null;
  if (!forModel.length && MODEL_ALIASES[norm(model)]) {
    alias = MODEL_ALIASES[norm(model)];
    forModel = byName(alias);
  }
  const list: Variant[] = (forModel.length ? forModel : all).map((v) => ({
    ...v,
    match: forModel.length > 0 && !!eng && eng.length >= 3 && norm(v.name).includes(eng),
  }));
  list.sort((a, b) => Number(b.match) - Number(a.match));
  return { variants: list, modelFound: forModel.length > 0, alias };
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

/** Entry points for wiring in one manual (handles both CHARM- and LEMON-style manuals). */
export async function lemonWiringIndex(variantUrl: string, refresh = false): Promise<TreeNode[]> {
  return cachedJson(
    `lemon:wiringIndex:${variantUrl}`,
    async () => {
      const url = `${variantUrl}Repair%20and%20Diagnosis/`;
      const main = mainOf(parseHtml(await fetchText(url, 90000)));
      const ul = main.children.find((c) => c.tag === 'ul');
      const tree = ul ? ulToTree(ul, url) : [];

      // CHARM layout: Diagrams > Electrical Diagrams / Connector Views, plus Locations
      const diagrams = tree.find((n) => n.title === 'Diagrams' && n.children);
      if (diagrams) {
        const pick = (t: string) => diagrams.children!.find((n) => n.title === t);
        const sections = [
          pick('Electrical Diagrams'),
          pick('Connector Views'),
          tree.find((n) => n.title === 'Locations'),
          pick('Diagram Information and Instructions'),
        ].filter(Boolean) as TreeNode[];
        if (sections.length) return sections;
      }

      // LEMON layout: wiring pages scattered under Quick Lookups / Electrical
      const all = leaves(tree);
      const wanted: [RegExp, string][] = [
        [/^System Wiring Diagrams$/i, 'System wiring diagrams'],
        [/OEM Overall Electrical Wiring Diagram$/i, 'OEM overall wiring diagram'],
        [/Connector End Views$/i, 'Connector end views'],
        [/Electrical Component Locations$/i, 'Component locations'],
        [/Wiring Diagram Abbreviations$/i, 'Wiring abbreviations'],
      ];
      const out: TreeNode[] = [];
      for (const [re, label] of wanted) {
        const hit = all.find((n) => re.test(n.title));
        if (hit) out.push({ ...hit, title: label });
      }
      if (out.length) return out;
      // Fallback: anything that mentions wiring/electrical diagrams
      return all.filter((n) => /wiring|electrical diagram/i.test(n.title)).slice(0, 40);
    },
    refresh,
  );
}

/** One page of a LEMON manual: diagram images + any sub-links. */
export async function getDiagramPage(url: string, refresh = false): Promise<DiagramPage> {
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
      return { url, title, blocks, tree, related: related.filter((r) => r.title && !/view "full tree"/i.test(r.title)) };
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

function yearRange(title: string): [number, number] | null {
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

import { find, hasClass, parseHtml, resolveUrl, textOf, type HNode } from './html';
import { cachedJson, fetchText, jdmList, jdmModelUrl, yearRange } from './wiring';

/**
 * Factory electrical wiring manuals (Toyota/Lexus EWD and similar) published on JDM FSM as
 * small static sites: index → system pages → PDFs + connector drawings. Every page has the
 * same layout, so one parser reads them all and the app shows them natively.
 */

export type EwdItem = { title: string; url: string; variant?: string; kind: 'pdf' | 'page' };
export type EwdGroup = { title: string; items: EwdItem[] };
export type EwdConnector = { code: string; name: string; info: string; img: string };
export type EwdPage = { url: string; title: string; groups: EwdGroup[]; connectors: EwdConnector[] };

export type EwdManual = {
  title: string; // manual name, e.g. "2007-2017 Land Cruiser … Wiring Diagram Europe (EM2663E)"
  folder: string; // JDM FSM folder of the manual
  site: string | null; // site/index.html when the manual is a readable site, else null (plain PDF folder)
  engineSystems: number; // systems written for this car's engine
  allSystems: number;
  engines: string[]; // engine codes the manual has diagrams for, e.g. ["1VD-FTV", "1GR-FE"]
};

// ---------- engine codes ----------

/** "4.5L 1VD-FTV" → "1VD"; Toyota-style codes are digit + two letters (1VD, 2UZ, 1GR, 3UR, 1KD…). */
export function engineKey(engine?: string | null): string | null {
  const m = (engine ?? '').toUpperCase().match(/\b(\d[A-Z]{2})\d?(?:-?[A-Z]{1,4})?\b/);
  return m ? m[1] : null;
}

/** Engine keys named in a title, e.g. "Cruise Control (1VD-FTV w/ DPF)" → ["1VD"]. */
function titleEngines(title: string): string[] {
  return [...title.toUpperCase().matchAll(/\b(\d[A-Z]{2})\d?-[A-Z]{1,4}\b/g)].map((m) => m[1]);
}

/** Full engine codes named in titles, most common first. */
function enginesIn(titles: string[]): string[] {
  const count = new Map<string, number>();
  for (const t of titles)
    for (const m of t.toUpperCase().matchAll(/\b(\d[A-Z]{2}\d?-[A-Z]{1,4})\b/g)) count.set(m[1], (count.get(m[1]) ?? 0) + 1);
  return [...count.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).map(([c]) => c);
}

/** Keep items for this engine (and items that don't name an engine). */
export function forEngineItems<T extends { title: string }>(items: T[], key: string | null): T[] {
  if (!key) return items;
  return items.filter((i) => {
    const codes = titleEngines(i.title);
    return !codes.length || codes.includes(key);
  });
}

// ---------- page parser ----------

function mainOf(root: HNode) {
  return find(root, (n) => n.tag === 'main') ?? root;
}

function ownText(a: HNode, skipClasses: string[]) {
  let out = '';
  const walk = (n: HNode) => {
    if (n.tag === '#text') out += n.text ?? '';
    else if (n.tag === 'img' || skipClasses.some((c) => hasClass(n, c))) return;
    else n.children.forEach(walk);
  };
  walk(a);
  return out.replace(/\s+/g, ' ').trim();
}

function spanText(a: HNode, cls: string) {
  const n = find(a, (x) => hasClass(x, cls));
  return n ? textOf(n).replace(/^\s*·\s*/, '').replace(/\s+/g, ' ').trim() : '';
}

export async function ewdPage(url: string, refresh = false): Promise<EwdPage> {
  return cachedJson(
    `ewd:page:${url}`,
    async () => {
      const main = mainOf(parseHtml(await fetchText(url, 60000)));
      const h1 = find(main, (n) => n.tag === 'h1');
      const title = h1 ? ownText(h1, ['count']) : 'Wiring';
      const groups: EwdGroup[] = [];
      const connectors: EwdConnector[] = [];
      let current: EwdGroup = { title: '', items: [] };
      groups.push(current);

      const addLink = (a: HNode) => {
        const href = a.attrs.href;
        if (!href || href.startsWith('#') || href === '/' || /^(\.\.\/)*index\.html$/.test(href)) return; // home links
        const abs = resolveUrl(url, href);
        // newer sites: "Title<span class=var>Before Jan 2013</span>"; older: "<b>Title</b><span>52 diagrams</span>"
        const bold = hasClass(a, 'card') ? find(a, (c) => c.tag === 'b') : null;
        const sub = bold ? find(a, (c) => c.tag === 'span') : null;
        const variant = sub ? textOf(sub).trim() : spanText(a, 'var');
        current.items.push({
          title: bold ? textOf(bold).trim() : ownText(a, ['var', 'kind']),
          url: abs,
          variant: variant || undefined,
          kind: /\.pdf($|\?)/i.test(abs) ? 'pdf' : 'page',
        });
      };

      const walk = (n: HNode) => {
        if (n.tag === 'nav' || n.tag === 'header' || n.tag === 'footer' || n.tag === 'script' || n.tag === 'h1') return;
        if (n.tag === 'h2' || (n.tag === 'summary' && hasClass(n.parent ?? n, 'more'))) {
          current = { title: textOf(n).replace(/\s+/g, ' ').trim(), items: [] };
          groups.push(current);
          return;
        }
        if (n.tag === 'ul' && hasClass(n, 'conn-list')) {
          for (const li of n.children.filter((c) => c.tag === 'li')) {
            const a = li.children.find((c) => c.tag === 'a' && !hasClass(c, 'rep'));
            const img = a && find(a, (c) => c.tag === 'img');
            const code = a && find(a, (c) => c.tag === 'code');
            const src = img?.attrs.src ?? a?.attrs.href; // older sites have no thumbnails
            if (!a || !src || !/\.svgz?$|\.png$|\.gif$|\.jpe?g$/i.test(src)) continue;
            connectors.push({
              code: code ? textOf(code).trim() : '',
              name: ownText(a, ['pins', 'only', 'where']).replace(code ? textOf(code).trim() : '', '').trim(),
              info: [spanText(a, 'pins'), spanText(a, 'only'), spanText(a, 'where')].filter(Boolean).join(' · '),
              img: resolveUrl(url, src),
            });
          }
          return;
        }
        if (n.tag === 'a') {
          addLink(n);
          return;
        }
        n.children.forEach(walk);
      };
      main.children.forEach(walk);
      return { url, title, groups: groups.filter((g) => g.items.length), connectors };
    },
    refresh,
  );
}

// ---------- finding the manual for a car ----------

async function siteOf(folder: string): Promise<string | null> {
  return cachedJson(`ewd:site:${folder}`, async () => {
    const html = await fetchText(folder);
    return /site\/index\.html/.test(html) ? `${folder}site/index.html` : null;
  });
}

const isWiring = (t: string) => /wiring|\bewd\b|electrical/i.test(t);

/**
 * Wiring manuals on JDM FSM for this car, best first: covers the year, and its systems
 * mention this car's engine. Works for export-market engines LEMON (US market) doesn't have.
 */
export async function findEwdManuals(
  car: { make: string; model: string; year: number; engine?: string | null },
  refresh = false,
): Promise<EwdManual[]> {
  return cachedJson(
    `ewd:find2:${car.make}:${car.model}:${car.year}:${car.engine ?? ''}`,
    async () => {
      const { url, exact } = await jdmModelUrl(car.make, car.model);
      if (!exact) return [];
      const wantPrado = /PRADO/i.test(car.model);
      const covers = (t: string) => {
        const r = yearRange(t);
        return !r || (car.year >= r[0] && car.year <= r[1]);
      };
      const top = await jdmList(url, car.year);
      // generation folders that cover the year (or manuals directly in the model folder)
      const gens = top.filter((n) => n.kind === 'folder' && covers(n.title) && /PRADO/i.test(n.title) === wantPrado);
      const candidates = [
        ...top.filter((n) => n.kind === 'folder' && isWiring(n.title) && covers(n.title)),
        ...(await Promise.all(gens.map((g) => jdmList(g.url!, car.year)))).flat().filter((n) => n.kind === 'folder' && isWiring(n.title) && covers(n.title)),
      ];
      // Older manuals are named by one year ("2005 Land Cruiser Wiring Diagram"); each year's issue is an
      // update that also covers later cars. Skip manuals newer than the car and try the closest year first.
      const issued = (t: string) => (yearRange(t) ? null : Number(t.match(/^((?:19|20)\d{2})\b/)?.[1] ?? NaN));
      const ranked = candidates
        .filter((c) => !(issued(c.title)! > car.year))
        .sort((a, b) => (issued(b.title) || 9999) - (issued(a.title) || 9999));
      const key = engineKey(car.engine);
      const out: EwdManual[] = [];
      for (const c of ranked.slice(0, 8)) {
        try {
          const site = await siteOf(c.url!);
          let engineSystems = 0;
          let allSystems = 0;
          let engines: string[] = [];
          if (site) {
            const idx = await ewdPage(site, refresh);
            const systems = idx.groups.flatMap((g) => g.items).filter((i) => /\/sys\//.test(i.url));
            allSystems = systems.length;
            engines = enginesIn(systems.map((x) => x.title));
            engineSystems = key ? systems.filter((s) => titleEngines(s.title).includes(key)).length : 0;
          }
          out.push({ title: c.title, folder: c.url!, site, engineSystems, allSystems, engines });
        } catch {
          // one broken manual must not hide the others
        }
      }
      return out.sort((a, b) => b.engineSystems - a.engineSystems || Number(!!b.site) - Number(!!a.site));
    },
    refresh,
  );
}

/** All PDF links on a page (to save a whole system or fuse-block list for offline at once). */
export function pdfsOf(page: EwdPage): EwdItem[] {
  return page.groups.flatMap((g) => g.items).filter((i) => i.kind === 'pdf');
}

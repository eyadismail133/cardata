/**
 * Minimal HTML parser (no DOM in React Native). Good enough for well-formed
 * server-generated pages: handles void tags and implicitly closed <li>/<p>.
 */
export type HNode = {
  tag: string; // '#text' for text nodes
  attrs: Record<string, string>;
  children: HNode[];
  text?: string;
  parent?: HNode;
};

const VOID = new Set(['img', 'br', 'hr', 'meta', 'link', 'input', 'source', 'wbr', 'area', 'base', 'col']);
const RAW = new Set(['script', 'style']);

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

export function decodeEntities(s: string) {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+|#39);/gi, (m, e: string) => {
    const k = e.toLowerCase();
    if (ENTITIES[k]) return ENTITIES[k];
    if (k.startsWith('#x')) return String.fromCodePoint(parseInt(k.slice(2), 16));
    if (k.startsWith('#')) return String.fromCodePoint(parseInt(k.slice(1), 10));
    return m;
  });
}

function parseAttrs(src: string) {
  const attrs: Record<string, string> = {};
  const re = /([^\s=/]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    attrs[m[1].toLowerCase()] = decodeEntities(m[3] ?? m[4] ?? m[5] ?? '');
  }
  return attrs;
}

export function parseHtml(html: string): HNode {
  const root: HNode = { tag: '#root', attrs: {}, children: [] };
  let cur = root;
  const re = /<!--[\s\S]*?-->|<!DOCTYPE[^>]*>|<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>|([^<]+)/g;
  let m: RegExpExecArray | null;

  const close = (tag: string) => {
    let n: HNode | undefined = cur;
    while (n && n.tag !== tag && n !== root) n = n.parent;
    if (n && n !== root) cur = n.parent ?? root;
  };

  while ((m = re.exec(html))) {
    if (m[4] !== undefined) {
      if (m[4].trim()) cur.children.push({ tag: '#text', attrs: {}, children: [], text: decodeEntities(m[4]), parent: cur });
      continue;
    }
    if (!m[2]) continue; // comment / doctype
    const tag = m[2].toLowerCase();
    if (m[1]) {
      close(tag);
      continue;
    }
    // implicit end tags
    if (tag === 'li') {
      let n: HNode | undefined = cur;
      while (n && n !== root && n.tag !== 'ul' && n.tag !== 'ol') {
        if (n.tag === 'li') {
          cur = n.parent ?? root;
          break;
        }
        n = n.parent;
      }
    }
    if (tag === 'p' && cur.tag === 'p') cur = cur.parent ?? root;

    const node: HNode = { tag, attrs: parseAttrs(m[3]), children: [], parent: cur };
    cur.children.push(node);
    if (RAW.has(tag)) {
      const end = html.toLowerCase().indexOf(`</${tag}`, re.lastIndex);
      re.lastIndex = end < 0 ? html.length : html.indexOf('>', end) + 1;
      continue;
    }
    if (!VOID.has(tag) && !m[3].trim().endsWith('/')) cur = node;
  }
  return root;
}

export function find(node: HNode, pred: (n: HNode) => boolean): HNode | null {
  if (pred(node)) return node;
  for (const c of node.children) {
    const r = find(c, pred);
    if (r) return r;
  }
  return null;
}

export function findAll(node: HNode, pred: (n: HNode) => boolean, out: HNode[] = []): HNode[] {
  if (pred(node)) out.push(node);
  for (const c of node.children) findAll(c, pred, out);
  return out;
}

export function textOf(node: HNode): string {
  if (node.tag === '#text') return node.text ?? '';
  if (node.tag === 'br') return '\n';
  return node.children.map(textOf).join('');
}

export function hasClass(n: HNode, cls: string) {
  return (n.attrs.class ?? '').split(/\s+/).includes(cls);
}

/** Resolves an href against the page URL (handles /abs, ../, relative). */
export function resolveUrl(base: string, href: string) {
  if (/^https?:\/\//i.test(href)) return href;
  const origin = base.match(/^https?:\/\/[^/]+/i)?.[0] ?? '';
  if (href.startsWith('/')) return origin + href;
  const dir = base.split('#')[0].split('?')[0].replace(/[^/]*$/, '');
  const parts = (dir.slice(origin.length) + href).split('/');
  const out: string[] = [];
  for (const p of parts) {
    if (p === '..') out.pop();
    else if (p !== '.') out.push(p);
  }
  return origin + out.join('/');
}

import Storage from 'expo-sqlite/kv-store';

/**
 * Online reference sites opened inside the in-app browser.
 * Their domains change often, so base URLs are editable in Settings.
 */
export const DEFAULT_BASES = {
  lemon: 'https://lemon-manuals.la',
  charm: 'https://charm.li',
  jdmfsm: 'https://jdmfsm.info',
  kolhosniki: 'https://www.kolhosniki.ru',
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

// Folder names used by LEMON / CHARM for makes whose vPIC name differs.
const LEMON_MAKE: Record<string, string> = {
  'MERCEDES-BENZ': 'Mercedes Benz',
  BMW: 'BMW', GMC: 'GMC', MINI: 'Mini', RAM: 'RAM', SAAB: 'Saab', KIA: 'Kia',
  'LAND ROVER': 'Land Rover', 'ALFA ROMEO': 'Alfa Romeo', VOLKSWAGEN: 'Volkswagen',
};

function titleCase(s: string) {
  return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

const JAPANESE = ['TOYOTA', 'LEXUS', 'NISSAN', 'INFINITI', 'HONDA', 'ACURA', 'MAZDA', 'MITSUBISHI', 'SUBARU', 'SUZUKI', 'ISUZU', 'DAIHATSU', 'SCION'];

const KOLHOSNIKI: Record<string, { path: string; label: string }> = {
  TOYOTA: { path: '/toyota', label: 'Toyota/Lexus EWD wiring' },
  LEXUS: { path: '/toyota', label: 'Toyota/Lexus EWD wiring' },
  SCION: { path: '/toyota', label: 'Toyota/Lexus EWD wiring' },
  NISSAN: { path: '/nissan', label: 'Nissan TIS' },
  INFINITI: { path: '/nissan', label: 'Nissan TIS' },
  MITSUBISHI: { path: '/mmcTis', label: 'Mitsubishi TIS' },
  FORD: { path: '/fordtis', label: 'Ford TIS (≤2011)' },
  OPEL: { path: '/tis2000', label: 'Opel TIS 2000' },
  VAUXHALL: { path: '/tis2000', label: 'Opel TIS 2000' },
  PEUGEOT: { path: '/servicebox', label: 'PSA ServiceBox wiring' },
  CITROEN: { path: '/servicebox', label: 'PSA ServiceBox wiring' },
  PORSCHE: { path: '/poses', label: 'Porsche POSES' },
  'LAND ROVER': { path: '/vedrover', label: 'Land Rover / Jaguar TIS' },
  JAGUAR: { path: '/vedrover', label: 'Land Rover / Jaguar TIS' },
  JEEP: { path: '/jeep', label: 'FCA wiring' },
  CHRYSLER: { path: '/jeep', label: 'FCA wiring' },
  DODGE: { path: '/jeep', label: 'FCA wiring' },
  RAM: { path: '/jeep', label: 'FCA wiring' },
  FIAT: { path: '/jeep', label: 'FCA wiring' },
  KIA: { path: 'https://superetka.com/gds', label: 'KIA GDS wiring' },
  HYUNDAI: { path: 'https://superetka.com/gds', label: 'KIA/Hyundai GDS wiring' },
  VOLKSWAGEN: { path: 'https://superetka.com/elsa', label: 'ELSA (VAG)' },
  AUDI: { path: 'https://superetka.com/elsa', label: 'ELSA (VAG)' },
  SKODA: { path: 'https://superetka.com/elsa', label: 'ELSA (VAG)' },
  SEAT: { path: 'https://superetka.com/elsa', label: 'ELSA (VAG)' },
  'MERCEDES-BENZ': { path: 'https://superetka.com/wisnet', label: 'Mercedes WIS' },
};

export type SourceLink = { title: string; subtitle: string; url: string };

export async function sourcesFor(make: string, year: number): Promise<SourceLink[]> {
  const b = await getBases();
  const m = make.toUpperCase();
  const folder = encodeURIComponent(LEMON_MAKE[m] ?? titleCase(m));
  const links: SourceLink[] = [
    {
      title: 'LEMON Manuals',
      subtitle: `${titleCase(m)} ${year} · repair & diagnosis, diagrams, DTCs (1960–2025)`,
      url: `${b.lemon}/${folder}/${year}/`,
    },
  ];
  if (year >= 1982 && year <= 2013) {
    links.push({
      title: 'CHARM',
      subtitle: `${titleCase(m)} ${year} · repair & diagnosis (1982–2013)`,
      url: `${b.charm}/${folder}/${year}/`,
    });
  }
  if (JAPANESE.includes(m)) {
    links.push({
      title: 'JDM FSM',
      subtitle: 'Japanese factory service manuals by chassis code',
      url: `${b.jdmfsm}/Auto/Japan/${encodeURIComponent(titleCase(m))}/`,
    });
  }
  const k = KOLHOSNIKI[m];
  if (k) {
    links.push({
      title: `Kolhosniki · ${k.label}`,
      subtitle: 'Online dealer wiring / TIS viewer',
      url: k.path.startsWith('http') ? k.path : `${b.kolhosniki}${k.path}`,
    });
  }
  links.push(
    { title: 'Kolhosniki · Alldata', subtitle: 'Online repair database viewer', url: `${b.kolhosniki}/lldata` },
    { title: 'Kolhosniki · Mitchell', subtitle: 'Online repair database viewer', url: `${b.kolhosniki}/mitchell` },
  );
  return links;
}

/** Kolhosniki's online wiring viewer for this make, if it has one. */
export async function kolhosnikiFor(make: string): Promise<SourceLink | null> {
  const k = KOLHOSNIKI[make.toUpperCase()];
  if (!k) return null;
  const b = await getBases();
  return {
    title: `Kolhosniki · ${k.label}`,
    subtitle: 'Online dealer wiring viewer (opens inside the app, needs internet)',
    url: k.path.startsWith('http') ? k.path : `${b.kolhosniki}${k.path}`,
  };
}

import Storage from 'expo-sqlite/kv-store';

/**
 * Manual sites the app reads its data from. Most data is shown natively; every site can
 * also be opened as a website inside the app when something isn't covered natively.
 * Their domains change often, so base URLs are editable in Settings.
 */
export const DEFAULT_BASES = {
  lemon: 'https://lemon-manuals.la',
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

/** Kolhosniki's dealer wiring viewers (need a free account on the site). */
const KOLHOSNIKI: Record<string, string> = {
  TOYOTA: '/toyota', LEXUS: '/toyota', SCION: '/toyota',
  NISSAN: '/nissan', INFINITI: '/nissan',
  MITSUBISHI: '/mmcTis',
  FORD: '/fordtis',
  OPEL: '/tis2000', VAUXHALL: '/tis2000',
  PEUGEOT: '/servicebox', CITROEN: '/servicebox',
  PORSCHE: '/poses',
  JEEP: '/jeep', CHRYSLER: '/jeep', DODGE: '/jeep', RAM: '/jeep', FIAT: '/jeep',
  KIA: 'https://superetka.com/gds', HYUNDAI: 'https://superetka.com/gds',
  VOLKSWAGEN: 'https://superetka.com/elsa', AUDI: 'https://superetka.com/elsa', SKODA: 'https://superetka.com/elsa', SEAT: 'https://superetka.com/elsa',
  'MERCEDES-BENZ': 'https://superetka.com/wisnet',
};

export async function kolhosnikiUrl(make: string): Promise<string | null> {
  const path = KOLHOSNIKI[make.toUpperCase()];
  if (!path) return null;
  return path.startsWith('http') ? path : `${(await getBases()).kolhosniki}${path}`;
}

/**
 * Manufacturers' own repair-information sites (EU law makes them sell access to independent
 * workshops). Used for makes the free sources don't cover. Opened inside the app, so wiring
 * PDFs opened there are saved to the car and work offline.
 */
export const OFFICIAL_SOURCES: Record<string, { title: string; subtitle: string; url: string }[]> = {
  IVECO: [
    {
      title: 'IVECO Tech Information (official)',
      subtitle: 'Repair manuals + wiring diagrams · Daily from €8.26/hour, Daily + Eurocargo from €19.19/hour · register as a workshop',
      url: 'https://techinformation.iveco.com/',
    },
    {
      title: 'IVECO Body Builder site (official, free)',
      subtitle: 'Bodybuilder instructions: electrical system, connectors and pin signals · free registration',
      url: 'https://newibb.iveco.com/',
    },
    {
      title: 'Free Iveco manuals (ManualsLib, no login)',
      subtitle: 'Owner manuals (fuse & relay boxes) and bodybuilder manuals (connectors, pin signals) for Daily and Eurocargo',
      url: 'https://www.manualslib.com/brand/iveco/',
    },
  ],
};

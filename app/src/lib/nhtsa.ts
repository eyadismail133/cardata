import Storage from 'expo-sqlite/kv-store';

// Free US government data (public domain): https://vpic.nhtsa.dot.gov/api/
const VPIC = 'https://vpic.nhtsa.dot.gov/api/vehicles';

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** Fetches with an offline cache: network first, cached copy if the network fails. */
async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  try {
    const data = await load();
    await Storage.setItem(key, JSON.stringify(data));
    return data;
  } catch (err) {
    const hit = await Storage.getItem(key);
    if (hit) return JSON.parse(hit) as T;
    throw err;
  }
}

export const POPULAR_MAKES = [
  'TOYOTA', 'NISSAN', 'HYUNDAI', 'KIA', 'MITSUBISHI', 'HONDA', 'CHEVROLET', 'FORD',
  'MERCEDES-BENZ', 'BMW', 'VOLKSWAGEN', 'AUDI', 'LEXUS', 'MAZDA', 'SUZUKI', 'ISUZU',
  'JEEP', 'DODGE', 'RAM', 'GMC', 'CHRYSLER', 'LAND ROVER', 'PEUGEOT', 'RENAULT',
  'OPEL', 'SKODA', 'SEAT', 'FIAT', 'VOLVO', 'SUBARU', 'PORSCHE', 'INFINITI',
  'CADILLAC', 'JAGUAR', 'MINI', 'CHERY', 'MG', 'GEELY', 'BYD', 'IVECO',
];

export async function getMakes(): Promise<string[]> {
  return cached('vpic:makes', async () => {
    const types = ['car', 'truck', 'multipurpose%20passenger%20vehicle%20(mpv)'];
    const all = await Promise.all(
      types.map((t) =>
        getJson<{ Results: { MakeName: string }[] }>(`${VPIC}/GetMakesForVehicleType/${t}?format=json`),
      ),
    );
    const names = new Set<string>(POPULAR_MAKES);
    all.forEach((r) => r.Results.forEach((m) => names.add(m.MakeName.trim().toUpperCase())));
    return [...names].sort();
  }).catch(() => [...POPULAR_MAKES].sort());
}

/**
 * Models sold outside the US are missing from the US government list (vPIC only has US-registered
 * vehicles, e.g. Iveco Z-series but no Daily). Their main models are added here.
 */
const NON_US_MODELS: Record<string, string[]> = {
  IVECO: ['Daily', 'Eurocargo', 'Stralis', 'S-Way', 'X-Way', 'Trakker', 'T-Way', 'EuroTrakker', 'EuroStar', 'EuroTech', 'Massif'],
};

export async function getModels(make: string): Promise<string[]> {
  const extra = NON_US_MODELS[make.trim().toUpperCase()] ?? [];
  const us = await usModels(make).catch((e) => {
    if (extra.length) return [] as string[];
    throw e;
  });
  return [...new Set([...extra, ...us])];
}

async function usModels(make: string): Promise<string[]> {
  return cached(`vpic:models2:${make}`, async () => {
    const r = await getJson<{ Results: { Make_Name: string; Model_Name: string }[] }>(
      `${VPIC}/GetModelsForMake/${encodeURIComponent(make)}?format=json`,
    );
    // vPIC matches the make as "contains": RAM also returns Ram-Lin, Brammo, RamVac… keep only this make
    const exact = r.Results.filter((m) => m.Make_Name.trim().toUpperCase() === make.trim().toUpperCase());
    const rows = exact.length ? exact : r.Results;
    return [...new Set(rows.map((m) => m.Model_Name.trim()))].sort((a, b) => a.localeCompare(b));
  });
}

export type VinInfo = {
  vin: string;
  make: string;
  model: string;
  year: number;
  engine: string;
  details: { label: string; value: string }[];
  error: string | null;
};

const VIN_FIELDS: [string, string][] = [
  ['Trim', 'Trim'],
  ['BodyClass', 'Body'],
  ['EngineModel', 'Engine code'],
  ['DisplacementL', 'Displacement (L)'],
  ['EngineCylinders', 'Cylinders'],
  ['FuelTypePrimary', 'Fuel'],
  ['TransmissionStyle', 'Transmission'],
  ['DriveType', 'Drive'],
  ['PlantCountry', 'Built in'],
  ['Manufacturer', 'Manufacturer'],
];

export async function decodeVin(vinRaw: string): Promise<VinInfo> {
  const vin = vinRaw.trim().toUpperCase();
  const r = await getJson<{ Results: Record<string, string>[] }>(
    `${VPIC}/DecodeVinValues/${encodeURIComponent(vin)}?format=json`,
  );
  const x = r.Results[0] ?? {};
  const disp = x.DisplacementL ? `${Number(x.DisplacementL).toFixed(1)}L` : '';
  const engine = [disp, x.EngineModel].filter(Boolean).join(' ');
  return {
    vin,
    make: (x.Make || '').toUpperCase(),
    model: x.Model || '',
    year: Number(x.ModelYear) || 0,
    engine,
    details: VIN_FIELDS.filter(([k]) => x[k]).map(([k, label]) => ({
      label,
      value: k === 'DisplacementL' ? Number(x[k]).toFixed(1) : x[k],
    })),
    error: x.ErrorCode && x.ErrorCode !== '0' ? x.ErrorText || null : null,
  };
}

export type Recall = {
  campaign: string;
  component: string;
  summary: string;
  consequence: string;
  remedy: string;
  date: string;
};

export async function getRecalls(make: string, model: string, year: number): Promise<Recall[]> {
  const url =
    `https://api.nhtsa.gov/recalls/recallsByVehicle?make=${encodeURIComponent(make)}` +
    `&model=${encodeURIComponent(model)}&modelYear=${year}`;
  return cached(`recalls:${make}:${model}:${year}`, async () => {
    const r = await getJson<{ results?: Record<string, string>[] }>(url);
    return (r.results ?? []).map((x) => ({
      campaign: x.NHTSACampaignNumber ?? '',
      component: x.Component ?? '',
      summary: x.Summary ?? '',
      consequence: x.Consequence ?? '',
      remedy: x.Remedy ?? '',
      date: x.ReportReceivedDate ?? '',
    }));
  });
}

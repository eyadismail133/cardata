/**
 * Generic (SAE J2012 / ISO 15031-6) OBD-II trouble codes — the standard code
 * titles that apply to every OBD-II vehicle. Manufacturer-specific codes
 * (P1xxx, B1xxx, U1xxx…) differ per brand: save the brand's DTC list to the
 * car's library under "Diagnostics / DTC".
 */
import { SAE_CODES } from './dtcCodes';

type Row = [code: string, title: string];

const ROWS: Row[] = [
  // Fuel & air metering
  ['P0010', 'Intake camshaft position actuator circuit (bank 1)'],
  ['P0011', 'Intake camshaft position timing over-advanced or system performance (bank 1)'],
  ['P0012', 'Intake camshaft position timing over-retarded (bank 1)'],
  ['P0013', 'Exhaust camshaft position actuator circuit (bank 1)'],
  ['P0014', 'Exhaust camshaft position timing over-advanced or system performance (bank 1)'],
  ['P0016', 'Crankshaft position – camshaft position correlation (bank 1 sensor A)'],
  ['P0017', 'Crankshaft position – camshaft position correlation (bank 1 sensor B)'],
  ['P0030', 'HO2S heater control circuit (bank 1 sensor 1)'],
  ['P0036', 'HO2S heater control circuit (bank 1 sensor 2)'],
  ['P0087', 'Fuel rail / system pressure too low'],
  ['P0088', 'Fuel rail / system pressure too high'],
  ['P0089', 'Fuel pressure regulator 1 performance'],
  ['P0093', 'Fuel system leak detected – large leak'],
  ['P0100', 'Mass or volume air flow circuit malfunction'],
  ['P0101', 'Mass or volume air flow circuit range/performance'],
  ['P0102', 'Mass or volume air flow circuit low input'],
  ['P0103', 'Mass or volume air flow circuit high input'],
  ['P0106', 'Manifold absolute pressure / barometric pressure circuit range/performance'],
  ['P0107', 'Manifold absolute pressure / barometric pressure circuit low input'],
  ['P0108', 'Manifold absolute pressure / barometric pressure circuit high input'],
  ['P0110', 'Intake air temperature circuit malfunction'],
  ['P0112', 'Intake air temperature circuit low input'],
  ['P0113', 'Intake air temperature circuit high input'],
  ['P0115', 'Engine coolant temperature circuit malfunction'],
  ['P0116', 'Engine coolant temperature circuit range/performance'],
  ['P0117', 'Engine coolant temperature circuit low input'],
  ['P0118', 'Engine coolant temperature circuit high input'],
  ['P0120', 'Throttle/pedal position sensor/switch A circuit malfunction'],
  ['P0121', 'Throttle/pedal position sensor/switch A circuit range/performance'],
  ['P0122', 'Throttle/pedal position sensor/switch A circuit low input'],
  ['P0123', 'Throttle/pedal position sensor/switch A circuit high input'],
  ['P0125', 'Insufficient coolant temperature for closed loop fuel control'],
  ['P0128', 'Coolant thermostat (coolant temperature below thermostat regulating temperature)'],
  ['P0130', 'O2 sensor circuit malfunction (bank 1 sensor 1)'],
  ['P0131', 'O2 sensor circuit low voltage (bank 1 sensor 1)'],
  ['P0132', 'O2 sensor circuit high voltage (bank 1 sensor 1)'],
  ['P0133', 'O2 sensor circuit slow response (bank 1 sensor 1)'],
  ['P0134', 'O2 sensor circuit no activity detected (bank 1 sensor 1)'],
  ['P0135', 'O2 sensor heater circuit malfunction (bank 1 sensor 1)'],
  ['P0136', 'O2 sensor circuit malfunction (bank 1 sensor 2)'],
  ['P0137', 'O2 sensor circuit low voltage (bank 1 sensor 2)'],
  ['P0138', 'O2 sensor circuit high voltage (bank 1 sensor 2)'],
  ['P0141', 'O2 sensor heater circuit malfunction (bank 1 sensor 2)'],
  ['P0151', 'O2 sensor circuit low voltage (bank 2 sensor 1)'],
  ['P0155', 'O2 sensor heater circuit malfunction (bank 2 sensor 1)'],
  ['P0171', 'System too lean (bank 1)'],
  ['P0172', 'System too rich (bank 1)'],
  ['P0174', 'System too lean (bank 2)'],
  ['P0175', 'System too rich (bank 2)'],
  ['P0190', 'Fuel rail pressure sensor circuit malfunction'],
  ['P0191', 'Fuel rail pressure sensor circuit range/performance'],
  ['P0192', 'Fuel rail pressure sensor circuit low input'],
  ['P0193', 'Fuel rail pressure sensor circuit high input'],
  ['P0200', 'Injector circuit malfunction'],
  ['P0201', 'Injector circuit malfunction – cylinder 1'],
  ['P0202', 'Injector circuit malfunction – cylinder 2'],
  ['P0203', 'Injector circuit malfunction – cylinder 3'],
  ['P0204', 'Injector circuit malfunction – cylinder 4'],
  ['P0205', 'Injector circuit malfunction – cylinder 5'],
  ['P0206', 'Injector circuit malfunction – cylinder 6'],
  ['P0217', 'Engine overheat condition'],
  ['P0219', 'Engine overspeed condition'],
  ['P0220', 'Throttle/pedal position sensor/switch B circuit malfunction'],
  ['P0222', 'Throttle/pedal position sensor/switch B circuit low input'],
  ['P0223', 'Throttle/pedal position sensor/switch B circuit high input'],
  ['P0230', 'Fuel pump primary circuit malfunction'],
  ['P0234', 'Turbo/supercharger overboost condition'],
  ['P0235', 'Turbocharger boost sensor A circuit'],
  ['P0299', 'Turbo/supercharger underboost'],
  // Ignition / misfire
  ['P0300', 'Random/multiple cylinder misfire detected'],
  ['P0301', 'Cylinder 1 misfire detected'],
  ['P0302', 'Cylinder 2 misfire detected'],
  ['P0303', 'Cylinder 3 misfire detected'],
  ['P0304', 'Cylinder 4 misfire detected'],
  ['P0305', 'Cylinder 5 misfire detected'],
  ['P0306', 'Cylinder 6 misfire detected'],
  ['P0307', 'Cylinder 7 misfire detected'],
  ['P0308', 'Cylinder 8 misfire detected'],
  ['P0325', 'Knock sensor 1 circuit malfunction (bank 1 or single sensor)'],
  ['P0327', 'Knock sensor 1 circuit low input (bank 1 or single sensor)'],
  ['P0328', 'Knock sensor 1 circuit high input (bank 1 or single sensor)'],
  ['P0335', 'Crankshaft position sensor A circuit malfunction'],
  ['P0336', 'Crankshaft position sensor A circuit range/performance'],
  ['P0340', 'Camshaft position sensor A circuit malfunction (bank 1 or single sensor)'],
  ['P0341', 'Camshaft position sensor A circuit range/performance (bank 1 or single sensor)'],
  ['P0345', 'Camshaft position sensor A circuit (bank 2)'],
  ['P0351', 'Ignition coil A primary/secondary circuit malfunction'],
  ['P0352', 'Ignition coil B primary/secondary circuit malfunction'],
  ['P0353', 'Ignition coil C primary/secondary circuit malfunction'],
  ['P0354', 'Ignition coil D primary/secondary circuit malfunction'],
  ['P0380', 'Glow plug/heater circuit A malfunction'],
  // Emission controls
  ['P0400', 'Exhaust gas recirculation flow malfunction'],
  ['P0401', 'Exhaust gas recirculation flow insufficient detected'],
  ['P0402', 'Exhaust gas recirculation flow excessive detected'],
  ['P0403', 'Exhaust gas recirculation circuit malfunction'],
  ['P0404', 'Exhaust gas recirculation circuit range/performance'],
  ['P0405', 'Exhaust gas recirculation sensor A circuit low'],
  ['P0420', 'Catalyst system efficiency below threshold (bank 1)'],
  ['P0430', 'Catalyst system efficiency below threshold (bank 2)'],
  ['P0440', 'Evaporative emission control system malfunction'],
  ['P0441', 'Evaporative emission control system incorrect purge flow'],
  ['P0442', 'Evaporative emission control system leak detected (small leak)'],
  ['P0443', 'Evaporative emission control system purge control valve circuit malfunction'],
  ['P0446', 'Evaporative emission control system vent control circuit malfunction'],
  ['P0455', 'Evaporative emission control system leak detected (gross leak)'],
  ['P0456', 'Evaporative emission control system leak detected (very small leak)'],
  ['P0461', 'Fuel level sensor circuit range/performance'],
  ['P0471', 'Exhaust pressure sensor range/performance'],
  ['P0480', 'Cooling fan 1 control circuit malfunction'],
  ['P0481', 'Cooling fan 2 control circuit malfunction'],
  // Speed / idle
  ['P0500', 'Vehicle speed sensor malfunction'],
  ['P0501', 'Vehicle speed sensor range/performance'],
  ['P0505', 'Idle control system malfunction'],
  ['P0506', 'Idle control system RPM lower than expected'],
  ['P0507', 'Idle control system RPM higher than expected'],
  ['P0520', 'Engine oil pressure sensor/switch circuit malfunction'],
  ['P0530', 'A/C refrigerant pressure sensor circuit malfunction'],
  ['P0562', 'System voltage low'],
  ['P0563', 'System voltage high'],
  ['P0571', 'Cruise control/brake switch A circuit malfunction'],
  // Computer & output
  ['P0600', 'Serial communication link malfunction'],
  ['P0601', 'Internal control module memory check sum error'],
  ['P0602', 'Control module programming error'],
  ['P0603', 'Internal control module keep alive memory (KAM) error'],
  ['P0604', 'Internal control module random access memory (RAM) error'],
  ['P0605', 'Internal control module read only memory (ROM) error'],
  ['P0606', 'Control module processor fault'],
  ['P0620', 'Generator control circuit malfunction'],
  ['P0627', 'Fuel pump A control circuit / open'],
  ['P0641', 'Sensor reference voltage A circuit / open'],
  ['P0651', 'Sensor reference voltage B circuit / open'],
  ['P0700', 'Transmission control system malfunction (MIL request)'],
  // Transmission
  ['P0705', 'Transmission range sensor circuit malfunction (PRNDL input)'],
  ['P0710', 'Transmission fluid temperature sensor circuit malfunction'],
  ['P0715', 'Input/turbine speed sensor circuit malfunction'],
  ['P0720', 'Output speed sensor circuit malfunction'],
  ['P0730', 'Incorrect gear ratio'],
  ['P0740', 'Torque converter clutch circuit malfunction'],
  ['P0741', 'Torque converter clutch circuit performance or stuck off'],
  ['P0750', 'Shift solenoid A malfunction'],
  ['P0755', 'Shift solenoid B malfunction'],
  ['P0760', 'Shift solenoid C malfunction'],
  ['P0765', 'Shift solenoid D malfunction'],
  ['P0770', 'Shift solenoid E malfunction'],
  ['P0841', 'Transmission fluid pressure sensor/switch A circuit range/performance'],
  ['P0868', 'Transmission fluid pressure low'],
  // Diesel aftertreatment (common)
  ['P2002', 'Diesel particulate filter efficiency below threshold (bank 1)'],
  ['P2096', 'Post catalyst fuel trim system too lean (bank 1)'],
  ['P2097', 'Post catalyst fuel trim system too rich (bank 1)'],
  ['P2101', 'Throttle actuator control motor circuit range/performance'],
  ['P2111', 'Throttle actuator control system – stuck open'],
  ['P2112', 'Throttle actuator control system – stuck closed'],
  ['P2135', 'Throttle/pedal position sensor/switch A/B voltage correlation'],
  ['P2138', 'Throttle/pedal position sensor/switch D/E voltage correlation'],
  ['P2187', 'System too lean at idle (bank 1)'],
  ['P2195', 'O2 sensor signal stuck lean (bank 1 sensor 1)'],
  ['P2196', 'O2 sensor signal stuck rich (bank 1 sensor 1)'],
  ['P2263', 'Turbo/supercharger boost system performance'],
  ['P2463', 'Diesel particulate filter – soot accumulation'],
  // Network
  ['U0001', 'High speed CAN communication bus'],
  ['U0073', 'Control module communication bus A off'],
  ['U0100', 'Lost communication with ECM/PCM A'],
  ['U0101', 'Lost communication with TCM'],
  ['U0121', 'Lost communication with anti-lock brake system (ABS) control module'],
  ['U0140', 'Lost communication with body control module'],
  ['U0151', 'Lost communication with restraints control module'],
  ['U0155', 'Lost communication with instrument panel cluster (IPC) control module'],
];

const HINTS: { match: RegExp; system: string; checks: string[]; only?: boolean }[] = [
  { match: /^P064[1-3]|^P065[1-3]|^P069[7-9]|^P06A[3-5]|^P06D[2-4]/, system: 'Sensor 5 V reference', only: true, checks: ['Measure the 5 V reference at the ECM pin and at each sensor on that circuit', 'Unplug the sensors on that circuit one by one: the voltage recovers at the shorted one', 'Harness chafing on that reference wire', 'ECM powers and grounds before blaming the ECM'] },
  { match: /^P067|^P068[0-4]|^P038[0-4]|^P054[0-3]/, system: 'Glow plugs / intake heater', checks: ['Glow plug resistance (each plug, usually under 2 Ω)', 'Glow plug relay / control module supply and fuse', 'Busbar and plug terminal nuts', 'Module feedback wire to ECM'] },
  { match: /^P056[0-3]|^P062[0-5]|^P065[4-9]/, system: 'Charging / supply voltage', checks: ['Battery voltage key-off (≈12.6 V) and running (13.5–14.7 V)', 'Battery terminals and engine-to-body grounds', 'Alternator field (L/FR) wire', 'ECM main relay and power feeds'] },
  { match: /^P200[2-3]|^P24[5-7]|^P242|^P246|^P2BA/, system: 'Diesel particulate filter (DPF)', checks: ['DPF differential pressure sensor hoses (cracked, swapped, blocked)', 'Pressure sensor 5 V reference & signal', 'Exhaust temperature sensors before/after DPF', 'Soot/ash load and regeneration history', 'Causes of high soot: injectors, EGR, boost leaks'] },
  { match: /^P20[4-9A-F]|^P20B|^P20E|^P22[0-1]|^P2BA/, system: 'SCR / AdBlue (DEF) & NOx sensors', checks: ['AdBlue level and quality (concentration ≈32.5 %)', 'AdBlue pump, lines and injector (crystals, blockage)', 'Tank / line heaters and their fuse', 'NOx sensor supply, CAN wiring and exhaust leaks'] },
  { match: /^P021[7]|^P0597|^P059[8-9]|^P048[0-3]|^P052[6-8]|^P2181/, system: 'Engine cooling', checks: ['Coolant level and air in the system', 'Thermostat opening', 'Fan relay, fuse and motor', 'Coolant temperature sensor vs real temperature (IR thermometer)'] },
  { match: /^P00[1-2]/, system: 'Variable valve timing', checks: ['Oil level & grade', 'OCV/VVT solenoid resistance and wiring', 'Timing chain stretch / marks', 'Cam & crank sensor signals'] },
  { match: /^P00[3-6]|^P01[3-6]/, system: 'Oxygen sensors', checks: ['Heater fuse and supply voltage', 'Heater resistance', 'Signal wire for shorts/chafing', 'Exhaust leaks before the sensor'] },
  { match: /^P008|^P009|^P019|^P0230|^P0627/, system: 'Fuel delivery', checks: ['Fuel pressure (key-on / running)', 'Fuel pump relay, fuse and ground', 'Filter / regulator', 'Rail pressure sensor 5 V reference & signal'] },
  { match: /^P010/, system: 'Air metering (MAF/MAP)', checks: ['Air leaks after the MAF', 'Dirty MAF element', 'Sensor 5 V / 12 V supply and ground', 'Signal voltage at idle and 2500 rpm'] },
  { match: /^P011|^P012[5-8]/, system: 'Temperature sensors / thermostat', checks: ['Sensor resistance vs temperature chart', 'Connector corrosion', 'Thermostat opening temperature'] },
  { match: /^P012[0-3]|^P022|^P21[0-3]/, system: 'Throttle / pedal (drive-by-wire)', checks: ['Throttle body carbon', 'TPS/APP 5 V reference and ground', 'Signal sweep without dropouts', 'Throttle relearn procedure after cleaning'] },
  { match: /^P017|^P2187|^P209/, system: 'Fuel trim', checks: ['Vacuum / intake leaks', 'Fuel pressure', 'MAF reading', 'Injector balance', 'Exhaust leaks before O2 sensor'] },
  { match: /^P020/, system: 'Injectors', checks: ['Injector resistance', 'Supply voltage on injector feed', 'ECM driver signal (noid light / scope)', 'Harness continuity to ECM pin'] },
  { match: /^P021[7-9]|^P023[4-9]|^P029|^P2263/, system: 'Engine protection / boost', checks: ['Coolant level & fan operation', 'Boost hoses and intercooler leaks', 'Wastegate / VGT actuator', 'Boost sensor signal'] },
  { match: /^P030/, system: 'Misfire', checks: ['Swap coil/plug to another cylinder', 'Injector on the affected cylinder', 'Compression / leak-down', 'Vacuum leak near the cylinder'] },
  { match: /^P03[2-4]/, system: 'Ignition sensors (knock/crank/cam)', checks: ['Sensor air gap and mounting torque', 'Shielded wire integrity', 'Reluctor / tone ring damage', 'Signal with scope'] },
  { match: /^P035|^P038/, system: 'Ignition coils / glow plugs', checks: ['Coil primary supply & ground', 'ECM trigger signal', 'Glow plug resistance and relay'] },
  { match: /^P04[0-1]/, system: 'EGR / catalyst', checks: ['EGR passages carbon', 'EGR valve operation', 'Catalyst temperature in/out', 'Downstream O2 sensor switching'] },
  { match: /^P04[2-3]/, system: 'Catalyst', checks: ['Upstream vs downstream O2 activity', 'Exhaust leaks', 'Misfire history (cat damage)'] },
  { match: /^P04[4-6]/, system: 'EVAP', checks: ['Fuel cap seal', 'Purge & vent valve operation', 'Smoke test the EVAP lines', 'Fuel level sensor'] },
  { match: /^P048/, system: 'Cooling fans', checks: ['Fan relay & fuse', 'Fan motor current draw', 'Control signal from ECM'] },
  { match: /^P05/, system: 'Speed / idle / auxiliary', checks: ['Sensor wiring & connector', 'Idle air path / throttle cleanliness', 'Battery & charging voltage'] },
  { match: /^P06/, system: 'Control module / reference voltage', checks: ['ECM powers and grounds', 'Shorted sensor pulling down 5 V reference (unplug one by one)', 'Charging system', 'Software updates'] },
  { match: /^P07|^P08/, system: 'Automatic transmission', checks: ['Fluid level and condition', 'Solenoid resistance at TCM connector', 'Speed sensor signals', 'TCM powers and grounds'] },
  { match: /^P2[0-4]/, system: 'Emissions / aftertreatment', checks: ['DPF differential pressure sensor and hoses', 'Regeneration history', 'O2 / NOx sensor signals'] },
  { match: /^U/, system: 'Network (CAN)', checks: ['CAN-H ≈ 2.5–3.5 V, CAN-L ≈ 1.5–2.5 V', 'Resistance CAN-H to CAN-L ≈ 60 Ω (key off, battery disconnected)', 'Module powers & grounds', 'Water ingress in connectors'] },
];

export type DtcInfo = {
  code: string;
  title: string;
  system: string;
  checks: string[];
  /** true: title is from the built-in SAE J2012 list. false: only the code structure is known. */
  generic: boolean;
  /** who defines this code's meaning */
  owner: 'SAE (same on every car)' | 'Manufacturer (differs per brand)' | 'Reserved';
};

// hand-checked titles first, then the full standard list
const MAP = new Map<string, string>([...Object.entries(SAE_CODES), ...ROWS]);
const ALL: Row[] = [...MAP.entries()].sort((a, b) => a[0].localeCompare(b[0]));
export const CODE_COUNT = ALL.length;

/** What the fault type in the title means electrically: checked before the system-specific steps. */
const FAULT_TYPES: { match: RegExp; checks: string[] }[] = [
  { match: /lost communication|bus off|communication bus/i, checks: ['Only one module missing → its fuse, power and ground; many missing → the bus wiring'] },
  { match: /invalid data/i, checks: ['Codes stored in the module that sends the data', 'Module software level / recent replacement or coding', 'Supply voltage during cranking'] },
  { match: /circuit low|low input|low voltage|circuit .*\blow\b/i, checks: ['Signal wire shorted to ground (chafing, pinched harness)', 'Sensor 5 V reference present at the connector', 'Unplug the sensor: does the reading change?'] },
  { match: /circuit high|high input|high voltage|circuit .*\bhigh\b/i, checks: ['Open circuit or bad ground on the sensor (high reading often = open)', 'Signal wire shorted to 5 V or 12 V', 'Connector pins pushed back or corroded'] },
  { match: /open|circuit malfunction|circuit\/open|control circuit$/i, checks: ['Connector seated and pins not corroded', 'Wire continuity from component to ECM pin (wiring diagram)', 'Component resistance against spec', 'Supply voltage / fuse for the component'] },
  { match: /range\/performance|performance|plausib|stuck|learn/i, checks: ['Compare live data with a related sensor or the real value', 'Mechanical cause first: leaks, blockage, binding, wrong part', 'Sensor contamination or wrong mounting'] },
  { match: /intermittent|erratic/i, checks: ['Wiggle-test harness and connector while watching live data', 'Loose pin fit / green corrosion', 'Harness rubbing near moving parts or heat'] },
  { match: /correlation/i, checks: ['Both sensors live: which one is wrong?', 'Shared 5 V reference or ground between the two sensors', 'Mechanical alignment (cam timing, pedal / throttle linkage)'] },
];

function checksFor(code: string, title: string): { system?: string; checks: string[] } {
  const hint = HINTS.find((h) => h.match.test(code));
  const fault = hint?.only ? undefined : FAULT_TYPES.find((f) => f.match.test(title));
  const checks = [...new Set(['Read freeze-frame data and note when it sets', ...(fault?.checks ?? []), ...(hint?.checks ?? [])])];
  return { system: hint?.system, checks: checks.length > 1 ? checks.slice(0, 8) : GENERIC_CHECKS };
}

const AREA: Record<string, string> = {
  P: 'Powertrain (engine / transmission)',
  B: 'Body (airbags, A/C, lighting, comfort)',
  C: 'Chassis (ABS, steering, suspension)',
  U: 'Network / communication',
};

/** Who defines the code (SAE J2012 code ranges). */
function ownerOf(code: string): DtcInfo['owner'] {
  const d = code[1];
  if (code[0] === 'P') {
    if (d === '0' || d === '2') return 'SAE (same on every car)';
    if (d === '1') return 'Manufacturer (differs per brand)';
    // P3000–P33FF manufacturer, P3400–P3FFF SAE
    return /^P3[0-3]/.test(code) ? 'Manufacturer (differs per brand)' : 'SAE (same on every car)';
  }
  if (d === '0') return 'SAE (same on every car)';
  if (d === '1' || d === '2') return 'Manufacturer (differs per brand)';
  return 'Reserved';
}

/** Sub-system from the 3rd character (SAE J2012) — certain for SAE powertrain codes. */
function subsystemOf(code: string): string | null {
  const c = code[2];
  if (code.startsWith('P0')) {
    return (
      ({
        '0': 'Fuel & air metering / auxiliary emission controls', '1': 'Fuel & air metering', '2': 'Fuel & air metering (injector circuit)',
        '3': 'Ignition system or misfire', '4': 'Auxiliary emission controls', '5': 'Vehicle speed, idle control & auxiliary inputs',
        '6': 'Computer & output circuits', '7': 'Transmission', '8': 'Transmission', '9': 'Transmission',
      } as Record<string, string>)[c] ?? null
    );
  }
  if (code.startsWith('P2')) {
    return (
      ({
        '0': 'Fuel & air metering / auxiliary emission controls', '1': 'Fuel & air metering', '2': 'Fuel & air metering',
        '3': 'Ignition system or misfire', '4': 'Auxiliary emission controls', '5': 'Auxiliary inputs',
        '6': 'Computer & output circuits', '7': 'Transmission', A: 'Fuel & air metering',
      } as Record<string, string>)[c] ?? null
    );
  }
  if (code.startsWith('P34')) return 'Cylinder deactivation';
  return null;
}

const GENERIC_CHECKS = ['Read freeze-frame data', 'Check related fuses, grounds and connectors', 'Use the wiring diagram for the circuit'];

export function describeCode(raw: string): DtcInfo | null {
  const code = raw.trim().toUpperCase();
  if (!/^[PBCU][0-3][0-9A-F]{3}$/.test(code)) return null;
  const owner = ownerOf(code);
  if (/^P0[A-D]/.test(code))
    return {
      code, owner, generic: false, system: 'Hybrid / electric drive',
      title: 'Hybrid or electric-vehicle code. This app covers diesel and gasoline engines only.',
      checks: ['Use the manufacturer’s hybrid / EV service information (high-voltage safety training required)'],
    };
  const title = MAP.get(code);
  if (title) {
    const { system, checks } = checksFor(code, title);
    const sub = subsystemOf(code);
    return { code, title, owner, generic: true, system: system ?? (sub ? `${AREA[code[0]]} · ${sub}` : AREA[code[0]]), checks };
  }
  // Not in the verified list: say only what the code structure tells for sure.
  const sub = subsystemOf(code);
  return {
    code,
    owner,
    generic: false,
    title:
      owner === 'Manufacturer (differs per brand)'
        ? 'Brand-specific code: its meaning depends on the make. Look it up in this car’s manual or the brand’s DTC list.'
        : 'Not in the offline list, so its exact meaning isn’t confirmed. Look it up in this car’s manual before repairing.',
    system: sub ? `${AREA[code[0]]} · ${sub}` : AREA[code[0]],
    checks: GENERIC_CHECKS,
  };
}

export function searchCodes(q: string, limit = 60): DtcInfo[] {
  const s = q.trim().toUpperCase();
  if (!s) return ALL.slice(0, limit).map(([c]) => describeCode(c)!);
  const exact = describeCode(s);
  const hits = ALL.filter(([c, t]) => c.startsWith(s) || t.toUpperCase().includes(s))
    .slice(0, limit)
    .map(([c]) => describeCode(c)!);
  if (exact && !hits.some((h) => h.code === exact.code)) hits.unshift(exact);
  return hits;
}

"""Builds the bundled Iveco manuals (electrical data) from the factory repair manuals.

Keeps only the pages that carry wiring, connector, pin-out, component, control-unit and engine
electronics data; drops generic warnings, mechanical repair, maintenance and troubleshooting.

    python -I scripts/extract-iveco-manual.py tector "<path>/Iveco tector.pdf"
    python -I scripts/extract-iveco-manual.py daily-e4 "<path>/Iveco Daily Euro 4 repair manual.pdf"

Writes assets/iveco/<id>.pdf and src/lib/iveco/<id>.ts (needs pymupdf).
Page numbers below are pages of the source PDF (1-based).
"""
import json
import re
import sys
from pathlib import Path

import pymupdf


def rng(a, b):
    return [(p, None) for p in range(a, b + 1)]


# ---------------------------------------------------------------------------------------------
# Eurocargo Tector 6-10 t, Print 603.93.381 (October 2004), section 14 Electric/Electronic system
# ---------------------------------------------------------------------------------------------
TECTOR_CARD = {
    1: 'Positive direct to the batteries', 2: 'Positive after main current switch', 3: 'Positive after main current switch (2)',
    4: 'Service power supply (+15/1)', 5: 'Service power supply (+15/1) (2)', 6: 'Service power supply (+15/2)',
    7: 'Body Controller (1)', 8: 'Body Controller (2)', 9: 'Body Controller (3)',
    10: 'EDC (connector B) (1)', 11: 'EDC (connector B) (2)', 12: 'EDC (connector A/C, 4 cylinders)',
    13: 'Instrument Cluster / Tachograph', 14: 'Immobilizer', 15: 'ABS', 16: 'ECAS P (rear air suspension)',
    17: 'ECAS FP (full air suspension)', 18: 'Additional heater AIRTOP2000', 19: 'Additional heater AIRTOP2000 with ADR',
    20: 'Manual air-conditioning', 21: 'CAN line', 22: 'Cigar lighter / Horns / Electric heater',
    23: 'Rotating lamps / Bed lights / Emergency light / Headlamp washer',
    24: 'Electric windows / Sunroof (with and without Bed Module)',
    25: 'Heated windscreen / Heated prefilter / Brake air drier / Heated seats',
    26: 'Central locking / Adjustable, heated mirrors', 27: 'Main current remote-control switch (TGC)',
    28: 'TGC prearrangement / ADR compliance', 29: 'Cab tipping / Total power take-off',
    30: 'Fridge / Voltage reducer / Car radio', 31: 'Loading board preset', 32: 'Body builder connectors',
    33: 'PTO (lateral, rear, total) / Differential lock', 34: 'Central unit DMI (opt. 5626)',
}

def tcard(n):
    return (1150 + n, f'Card {n}: {TECTOR_CARD[n]}')

TECTOR_CATEGORIES = [
    ('wiring', 'Wiring diagrams (circuit cards)', 'All 34 circuit cards: power, Body Controller, EDC, cluster, ABS, ECAS, options',
     [tcard(n) for n in range(1, 35)]),
    ('body', 'Body Controller (IBC)', 'Location, linking connectors A-E, pin-outs and its wiring cards',
     [(776, 'Body Controller: linking connectors (overview)'), (777, 'Connector A (black): component control'),
      (778, 'Connector B (white)'), (779, 'Connector C (black)'), (780, 'Connector D (blue)'), (781, 'Connector pin-out view'),
      (676, 'Earth points behind the Body Controller'), tcard(7), tcard(8), tcard(9)]),
    ('ecu', 'Engine ECU (EDC 7)', 'EDC 7 injection: ECU connectors A/B/C pin-outs, sensors, injectors, wiring',
     [(783, 'EDC 7 system description'), (784, 'EDC 7 functions'), (785, 'Injection system assembly'), (786, 'Injection system components'),
      (787, 'Arrangement of the sensors'), (788, 'Sensor list'), (789, 'EDC 7 ECU: connectors A, B, C'),
      (790, 'Sensors connector C pin-out'), (791, 'Frame connector B pin-out (1)'), (792, 'Frame connector B pin-out (2)'),
      (793, 'Electro-injectors connector A pin-out'), (794, 'Sensors: connector, view and wiring'),
      (795, 'Crankshaft sensor (48035)'), (796, 'Fuel pressure sensor (85157)'), (797, 'High-pressure pump / pressure regulator'),
      (798, 'Electro-injector'), (799, 'Connecting connectors'), (800, 'Fuel temperature sensor / filter heater'),
      (801, 'Fuel pre-filter'), (802, 'Clutch sensor'), (803, 'Pre/post heating resistance'), (804, 'Exhaust brake solenoid valve'),
      (805, 'Diagnostic adapters (MODUS, IT2000, IWT)'), (806, 'Testing methods / warning lights'),
      (672, 'Engine F4AE0481 electrical components'), tcard(10), tcard(11), tcard(12)]),
    ('tacho', 'Tachograph', 'Tachograph connectors and pin-out, cluster/tachograph wiring card',
     [(782, 'Tachograph connectors and pin-out'), tcard(13)]),
    ('cluster', 'Instrument cluster & dashboard', 'Instrument panel, central dashboard, cluster pin-out, warning lights, fault codes',
     [(752, 'Instrument panel'), (753, 'Central dashboard'), (754, 'Central dashboard (models)'), (755, 'Instrument cluster'),
      (756, 'Cluster display'), (757, 'Cluster models (Baseline / Highline)'), (758, 'Warning lights on the cluster'),
      (759, 'Failure indicators on the display (1)'), (760, 'Failure indicators on the display (2)'), (761, 'Pop-up events'),
      (762, 'Cluster pin-out'), (678, 'Earth points behind the cluster'), (855, 'Diagnosis through the cluster'),
      (856, 'System initialization screen'), (857, 'Diagnostic screen / anomaly codes'), (858, 'Fault code (SPN) format'), tcard(13)]),
    ('fuses', 'Fuses, relays & central unit', 'Central interconnecting unit, remote-control switches, fuse ratings, connectors A-I',
     [(763, 'Central interconnecting unit'), (764, 'Remote-control switch (relay) assembly'), (765, 'Fuse assembly'),
      (766, 'Fuse ratings'), (767, 'Connector assembly'), (768, 'Connectors A, B, C'), (769, 'Connector E'), (770, 'Connector F'),
      (771, 'Connectors G, H'), (772, 'Connector I'), (773, 'Internal wiring diagram'), (774, 'Steering column stalk'),
      (775, 'Position of electronic control units')]),
    ('connectors', 'Connectors & junctions', 'Cab/chassis junction connectors, pin-outs, joints JC1-JC6, branch points',
     [(691, 'Junction connectors location (cab / chassis)'), (692, 'List of connectors (cab)'), (693, 'Junction connectors location (chassis)'),
      (694, 'List of connectors (chassis)'), (695, 'Which connector sits in which junction block (1)'), (696, 'Which connector sits in which junction block (2)')]
     + [(p, None) for p in range(697, 736)]),
    ('bulkhead', 'Bulkhead (cab-chassis) & diagnosis connector', 'Through-wall connectors A-F with pin-outs, 30-pin diagnosis connector',
     [(736, 'Bulkhead overview'), (737, 'Connector A (white)'), (738, 'Connector A pin-out'), (739, 'Connector B (brown)'),
      (740, 'Connector B pin-out'), (741, 'Connector C (white)'), (742, 'Connector C pin-out'), (743, 'Connector D (white)'),
      (744, 'Connector D pin-out'), (745, 'Connector E (green)'), (746, 'Connector E pin-out'), (747, 'Connector F (black)'),
      (748, 'Connector F pin-out'), (749, 'Diagnosis connector (front view)'), (750, 'Diagnosis connector pin-out'),
      (751, 'Bulkhead measurement adapter')]),
    ('power', 'Power supply, grounds & starting', 'Batteries, power cables, ground points, starting, alternator, starter motor',
     [(671, 'Basic system / electrical characteristics'), (673, 'Positive network / power cables'), (674, 'Electric connections M6, M8'),
      (675, 'Ground point identification'), (676, 'Earth points behind the Body Controller'), (677, 'Roof panel ground point'),
      (678, 'Earth points behind the cluster'), (679, 'Ground points M6, M8, T1, T2'), (680, 'Rear left side-member ground (M5)'),
      (681, 'Front left side-member ground (M7)'), (682, 'Starting from the driver seat'), (683, 'Starting from the engine compartment'),
      (684, 'Alternator'), (685, 'Starter motor'), (667, 'Ground and electromagnetic compatibility'), (668, 'Grounding practical tips'),
      tcard(1), tcard(2), tcard(3), tcard(4), tcard(5), tcard(6), tcard(27), tcard(28)]),
    ('can', 'CAN line', 'CAN network, efficiency tests and CAN wiring card',
     [(669, 'CAN line'), (670, 'Efficiency tests on the CAN line'), tcard(21)]),
    ('abs', 'ABS', 'ABS ECU (Bosch) pin-out, sensors, modulators, component location',
     [(807, 'ABS: ECU location'), (808, 'Component location (electric)'), (809, 'Component location (pneumatic)'),
      (810, 'ECU (Bosch) connector pin-out'), (811, 'Duplex distributor / brake switch'), (812, 'Sensors and solenoid valves'),
      (813, 'Warning lights'), tcard(15)]),
    ('ecas', 'ECAS air suspension', 'ECAS ECU (86023) pin-out, level sensors, distributors, remote control',
     [(814, 'ECAS'), (815, 'ECU (86023) and pin-out'), (816, 'Component location'), (817, 'ECU connectors X1 / X2'),
      (818, 'Level sensor'), (819, 'Axle electropneumatic distributor (78242)'), (820, 'Rear axle electropneumatic distributor (78243)'),
      (821, 'Remote control (85065)'), (822, 'Through-wall joint F'), (823, 'Rear air suspension diagram'),
      (824, 'Full air suspension diagram'), (825, 'Error messages (1)'), (826, 'Error messages (2)'), tcard(16), tcard(17)]),
    ('immo', 'Immobilizer', 'Immobilizer ECU, keys, aerial, code card, key memorisation',
     [(829, 'Immobilizer: description'), (830, 'Components'), (831, 'Immobilizer control unit'), (832, 'Control unit pin-out'),
      (833, 'Electronic keys'), (834, 'Aerial'), (835, 'Code card'), (836, 'Emergency starting procedure'),
      (837, 'Key memorisation'), (838, 'System self-testing'), (839, 'Replacing components'), tcard(14)]),
    ('engine-brake', 'Engine brake', 'Engine brake with EDC: operation and components',
     [(827, 'Engine brake'), (828, 'System components')]),
    ('dmi', 'DMI central unit (opt. 5626)', 'Data Management Interface: description, connector pin-out, wiring card',
     [(840, 'DMI central unit'), (841, 'Connector pin-out'), tcard(34)]),
    ('heater', 'Auxiliary heater (Webasto)', 'Webasto heater: connections, components, ST X1 connector, wiring cards',
     [(p, None) for p in range(842, 853)] + [tcard(18), tcard(19)]),
    ('codes', 'Component codes', 'Iveco component code list (5-digit codes on the wiring diagrams)',
     [(686, 'Component codes (1)'), (687, 'Component codes (2)'), (688, 'Component codes (3)'), (689, 'Component codes (4)'),
      (690, 'Component codes (5)')]),
]



# ---------------------------------------------------------------------------------------------
# Daily Euro 4 (2006-2011, F1A 2.3 and F1C 3.0 engines), Print 603.93.651 (March 2006),
# as downloaded from ManualsLib: PDF page = manual's ManualsLib page + 35.
# ---------------------------------------------------------------------------------------------
DAILY_CARDS = [  # (pdf page, card)
    (1146, 'Card 1: Power network'), (1147, 'Card 2: Cab interior components'),
    (1148, 'Card 3: Window winders / Electric mirrors'), (1149, 'Card 4: Cab interior components'),
    (1150, 'Card 5: Various loads'), (1151, 'Card 6A: Telma decelerator'),
    (1152, 'Card 6B: Differential locking / Heated rear window and windscreen'), (1153, 'Card 7A: Air spring suspension'),
    (1154, 'Card 7B: Additional heater / Power take-off'), (1155, 'Card 8: Cruise control / Climate control'),
    (1156, 'Card 9A: Automatic gearbox'), (1157, 'Card 9B: ESP 8'), (1158, 'Card 10: External illumination'),
    (1159, 'Card 11A: ASR'), (1160, 'Card 11B: Camera'), (1161, 'Card 12: External illumination'),
    (1162, 'Card 13A: Air bag'), (1163, 'Card 13B: ABS 8'), (1164, 'Card 14A: EDC 16 (1)'), (1165, 'Card 14B: EDC 16 (2)'),
    (1166, 'Card 15B: Cab interior components'), (1167, 'Card 16: CAN lines / Tachograph / Parking sensors'),
]
DC = dict((t.split(':')[0], (p, t)) for p, t in DAILY_CARDS)


def dcard(n):
    return DC[f'Card {n}']


DAILY_CATEGORIES = [
    ('engine-id', 'Which engine? Models & engine codes', 'Identification plate, model list with engines, F1A / F1C engine codes',
     [(52, 'Vehicle identification plate'), (53, 'Composition of models (1)'), (54, 'Composition of models (2)'),
      (55, 'Alphanumeric vehicle coding'), (56, 'Programming family'), (97, 'F1A 2.3 engine identification code'),
      (252, 'F1C 3.0 engine identification code')]),
    ('wiring', 'Wiring diagrams (circuit cards)', 'All 22 circuit cards: power, cab, lights, EDC 16, ABS/ESP, air bag, CAN',
     [(1144, 'Circuit cards index')] + DAILY_CARDS),
    ('body', 'Body Computer (86116)', 'Body Computer, cab connector LN, instrument panel PF, bonnet AV, fitter connector',
     [(1034, 'Body Computer (86116)'), (1035, 'Body Computer (2)'), (1036, 'Body Computer (3)'),
      (1037, 'Black cab junction connector LN'), (1038, 'Connector LN (pin-out)'),
      (1039, 'Blue instrument panel junction connector PF'), (1040, 'Blue bonnet junction connector AV'),
      (1041, 'Connector AV (pin-out)'), (1042, 'Fitter connector (72068)'), (1043, 'Fitter connector (pin-out)'),
      (1123, 'Body Computer in the immobilizer system'), dcard(2), dcard(4), dcard('15B')]),
    ('ecu', 'Engine ECU (Bosch EDC 16)', 'EDC 16 ECU, connectors A (engine) and K (cab), sensors, injectors, EGR, DPF',
     [(1044, 'EDC 16: Euro 4 engine features'), (1045, 'Exhaust pollutant reduction'), (1046, 'EGR system'),
      (1047, 'DPF catalyst'), (1048, 'Particulate filter components location'), (1049, 'Throttle valve assembly')]
     + [(1053, 'EDC 16 functions (1)'), (1054, 'EDC 16 functions (2)'), (1055, 'EDC 16 functions (3)'),
        (1056, 'EDC 16 functions (4)')]
     + [(1057, 'EDC system components'), (1058, 'EDC system components (2)'), (1059, 'Bosch EDC 16 control unit'),
        (1060, 'ECU connector A (engine injection cable)'), (1061, 'Connector A pin-out'),
        (1062, 'ECU connector K (cab-bonnet cable)'), (1063, 'Connector K pin-out'), (1064, 'Accelerator pedal sensor'),
        (1065, 'Brake pedal switches (53501) / clutch switch (42374)'), (1066, 'Preheat plug control unit (F1A/F1C)'),
        (1067, 'RPM / timing sensors (F1C)'), (1068, 'Timing (stroke) sensor (F1C)'), (1069, 'RPM sensor'),
        (1070, 'Timing sensor'), (1071, 'Timing sensor (2)'), (1072, 'Rail pressure (F1C)'), (1073, 'Air temperature/pressure sensor'),
        (1074, 'Atmospheric pressure / coolant / fuel temperature sensors'), (1075, 'Injectors'),
        (1076, 'Electromagnetic fan coupling'), (1077, 'Camshaft sensor (F1A) 48042'), (1078, 'Flywheel and RPM sensor'),
        (1079, 'Flywheel / timing sensor data'), (1080, 'Rail pressure (F1A)'), (1081, 'Rail pressure (F1A) (2)'),
        (1082, 'Air temperature / pressure meter'), (1083, 'Air meter (2)'), (1084, 'Fuel filter (heater, water sensor)'),
        (1085, 'Fuel pump / fuel level'), dcard('14A'), dcard('14B')]),
    ('f1a', 'F1A 2.3 engine electronics', 'F1A injection system (EDC 16): operation, rail, injectors, glow plugs, sensors, actuators',
     [(97, 'F1A engine identification code'), (200, 'High-pressure electronic injection (EDC 16)'), (202, 'System operation'),
      (203, 'Diesel warming, flow corrections'), (204, 'Cold starting / cut-off'), (206, 'Operation'),
      (208, 'Functional diagram of hydraulic system'), (209, 'Fuel pump'), (210, 'Fuel filter UFI (heater, sensor)'),
      (211, 'Fuel filter Filtrauto'), (212, 'High-pressure pump CPH1'), (213, 'Pressure control valve'),
      (214, 'Rail (hydraulic accumulator)'), (215, 'Electro-injectors'), (216, 'EDC 16 control unit / injector codes'),
      (217, 'Sensors: glow plug unit, RPM, camshaft'), (218, 'Sensors: air temp/pressure, clutch, pedals'),
      (219, 'Actuators (PWM)'), dcard('14A'), dcard('14B')]),
    ('f1c', 'F1C 3.0 engine electronics', 'F1C injection system (EDC 16): flow meter, throttle, rail, injectors, glow plugs, sensors',
     [(252, 'F1C engine identification code'), (350, 'EGR components: air flow meter'), (351, 'Throttle valve assembly'),
      (356, 'High-pressure electronic injection (EDC 16)'), (358, 'System operation'), (359, 'Diesel warming, flow corrections'),
      (360, 'Cold starting / cut-off'), (361, 'Operation / hydraulic system'), (362, 'Feed and fuel recirculation'),
      (363, 'Functional diagram of hydraulic system'), (364, 'Fuel pump'), (365, 'Fuel filter Filtrauto'),
      (366, 'Fuel filter UFI (heater, sensor)'), (367, 'CP3.2 high-pressure pump'), (368, 'Pressure regulator'),
      (369, 'Rail (hydraulic accumulator)'), (370, 'Electro-injectors'), (371, 'Injector correction codes'),
      (372, 'Sensors: glow plug unit, RPM, timing'), (373, 'Sensors: air temp/pressure, clutch, pedals'),
      (374, 'Actuators (PWM)'), dcard('14A'), dcard('14B')]),
    ('tacho', 'Tachograph', 'Every page with tachograph wiring: fuse, connectors, warning light, CAN, speed sensor',
     [(990, 'Fuse F39: car radio / chrono-tachograph'), (994, 'Junction connector M: tachograph positive'),
      (1018, 'Bonnet-instrument panel junction: tachograph transmitter'), (1022, 'Cluster warning light: tachograph failure'),
      (1031, 'CAN line C: digital tachograph'), (1032, 'CAN line diagram'), (1127, 'Digital tachograph with automatic gearbox'),
      (1137, 'Vehicle speed sensor to tachograph'), dcard(16)]),
    ('cluster', 'Instrument cluster & dashboard', 'Cluster, warning lights, display, steering column switches, panel switches, optional box',
     [(1022, 'Instrument cluster / warning lights'), (1023, 'Instrument cluster pin-out'), (1024, 'Display screen'),
      (1025, 'Steering column switch unit'), (1026, 'Central instrument panel'), (1027, 'Instrument panel switch assembly'),
      (1028, 'Optional box'), (1029, 'Optional box fuses / relays'), (1030, 'Optional box pin-out')]),
    ('fuses', 'Fuses, relays & central units', 'Dashboard unit CPL (75002), engine bay unit CVM (75001), fuse and relay tables',
     [(988, 'Dashboard central unit CPL (75002)'), (989, 'CPL (2)'), (990, 'Fuses / relays identification'),
      (991, 'CPL internal electrical scheme'), (997, 'Engine bay central unit CVM (75001)')]
     + [(998, 'CVM fuses / relays identification'), (999, 'CVM fuse and relay ratings'), (1000, 'CVM internal electrical scheme'),
        (1001, 'CVM junction connectors'), (1002, 'CVM junction connector A'), (1003, 'CVM junction connector C')]
     + [(1137, 'Remote control switches / fuses assembly (automatic gearbox)')]),
    ('connectors', 'Connectors & junctions', 'Junction connectors L, M, R, H, D, E, F, bonnet-panel junctions, welds, EOBD',
     [(992, 'Junction connectors'), (993, 'Junction connector L'), (994, 'Junction connector M'), (995, 'Junction connector R'),
      (996, 'Junction connector H'), (1004, 'Junction connectors D, E, F'), (1011, 'Junction welds'), (1012, 'Junction welds (2)'),
      (1013, 'Wiring harness sections'), (1014, 'Wiring harness sections (2)'), (1015, 'Wiring harness sections (3)'),
      (1016, 'Bonnet-panel junction 600/601H'), (1017, 'Bonnet-panel junction 600/601B'), (1018, 'Bonnet-panel junction 600/601D'),
      (1019, 'Bonnet-panel junction 600/601G'), (1020, 'Bonnet-panel junction 600/601A'), (1021, 'Bonnet-panel junction 600/601C'),
      (1142, 'Diagnosis connector EOBD'), (1143, 'Diagnosis instruments')]),
    ('power', 'Power supply, grounds & starting', 'Power network, battery CBA, earth points, battery, alternator, starter',
     [(976, 'Abbreviations and wiring symbols'), (977, 'Laying electric circuits'), (978, 'Earth and EMC'),
      (979, 'Practical advice'), (980, 'Ultrasonic cable welding'), (985, 'Power network'), (986, 'Positive network (CBA)'),
      (987, 'Positive network (2)'), (1005, 'Negative network / earth points'), (1006, 'Earth points (2)'),
      (1007, 'Earth points (3)'), (1008, 'Battery'), (1009, 'Bosch KCBI 14V 110A alternator'), (1010, 'EV 12V 2.3 kW starter'),
      dcard(1)]),
    ('can', 'CAN lines', 'CAN C and B lines and the CAN circuit card',
     [(1031, 'CAN lines: system description'), (1032, 'CAN line C'), (1033, 'CAN line B'), dcard(16)]),
    ('abs', 'ABS 8 / ESP 8 / ASR', 'ABS, ESP and ASR control unit pin-outs, modulator, sensors, warning lights',
     [(1086, 'ABS 8 / ESP 8'), (1087, 'Four crossed channel system / modulator'), (1088, 'Four parallel channel system'),
      (1089, 'ABS 8 control unit pin-out'), (1090, 'ESP 8 control unit pin-out'), (1091, 'ASR 8 pin-out (4 channels X)'),
      (1092, 'ASR 8 pin-out (4 channels II)'), (1096, 'Warning light legend'), (1097, 'ESP components: yaw sensor'),
      (1098, 'Longitudinal acceleration sensor'), (1099, 'Steering angle sensor'), dcard('9B'), dcard('11A'), dcard('13B')]),
    ('airbag', 'Air bag', 'Air bag control unit pin-out, spiral contact, pretensioners, curtain air bags',
     [(1101, 'Air bag system'), (1103, 'Intervention logics'), (1112, 'Air bag components'), (1113, 'Electronic control unit'),
      (1114, 'Control unit pin-out'), (1115, 'Spiral contact'), (1116, 'Pretensioners'), (1117, 'Curtain air bag'),
      (1119, 'Driver / passenger air bag modules'), dcard('13A')]),
    ('immo', 'Immobilizer & alarm', 'Immobilizer with Body Computer, warning lamp, antenna, storing new keys',
     [(1121, 'Immobilizer'), (1122, 'Operation description'), (1123, 'Body Computer / diagnosis connector'),
      (1124, 'Warning lamp / antenna'), (1125, 'Storing new keys'), (1141, 'Alarm (in Body Computer)')]),
    ('gearbox', 'Automatic gearbox 6AS400 & PTO', 'Gearbox control unit pin-outs A/B, actuators, gear selector, PTO',
     [(1126, '6AS 400 automatic transmission'), (1127, 'Electronic management'), (1128, 'System control unit'),
      (1129, 'Control unit pin-out: gearbox side (A)'), (1130, 'Control unit pin-out: vehicle side (B)'),
      (1131, 'Gearbox actuator'), (1132, 'Gearbox actuator wiring'), (1133, 'Clutch actuator'), (1134, 'Clutch actuator wiring'),
      (1135, 'Accelerator pedal'), (1136, 'Gear selector'), (1138, 'PTO'), (1139, 'PTO engaging / disengaging'),
      (1140, 'PTO display'), dcard('9A'), dcard('7B')]),
    ('ecas', 'Air suspension (WABCO ECAS)', 'ECAS electric and pneumatic system, levelling, level sensor',
     [(806, 'ECAS electric system'), (807, 'ECAS pneumatic system'), (808, 'Pneumatic system on vehicle'),
      (809, 'Vehicles with ABS'), (810, 'Self-levelling, lifting, lowering'), (811, 'ECU programming / level sensor'),
      dcard('7A')]),
    ('codes', 'Component codes', 'Iveco technical codes (5-digit codes used on the wiring diagrams)',
     [(981, 'Technical codes (1)'), (982, 'Technical codes (2)'), (983, 'Technical codes (3)'), (984, 'Technical codes (4)')]),
]


MANUALS = {
    'tector': {
        'title': 'Iveco Eurocargo Tector 6-10 t',
        'source': 'Eurocargo Tector 6-10 t repair manual (Print 603.93.381, October 2004), electric/electronic section',
        'categories': TECTOR_CATEGORIES,
        'code_pages': list(range(686, 691)) + [692, 694],
        'running': r'EUROCARGO TECTOR 6-10 t|ELECTRIC/ELECTRONIC SYSTEM|Base - October 2004|Print 603\.93\.381',
    },
    'daily-e4': {
        'title': 'Iveco Daily Euro 4 (2006-2011)',
        'source': 'Daily Euro 4 repair manual (Print 603.93.651, March 2006): electrical section and F1A / F1C engine electronics',
        'categories': DAILY_CATEGORIES,
        'code_pages': list(range(981, 985)),
        'running': r'DAILY EURO 4|ELECTRIC/ELECTRONIC SYSTEM|F1[AC] ENGINE|REAR AIR SUSPENSIONS|GENERAL|Base - March 2006'
                   r'|Print 603\.93\.[0-9]+|Downloaded from www\.Manualslib\.com manuals search engine',
    },
}

HEADER = re.compile(r'^(\d+|Figure \d+|Ref\.|d|Page|[A-Z]?\d{5,6})$', re.I)


def clean(t):
    t = re.sub('[\N{HYPHEN}-\N{HORIZONTAL BAR}\N{MINUS SIGN}\N{REPLACEMENT CHARACTER}]', '-', t)
    t = t.replace('\N{RIGHT SINGLE QUOTATION MARK}', "'").replace('\N{LEFT DOUBLE QUOTATION MARK}', '"').replace('\N{RIGHT DOUBLE QUOTATION MARK}', '"')
    return re.sub(r'\s+', ' ', t.replace('--', '-')).strip()


def short(t, n=60):
    return t if len(t) <= n else t[:n].rsplit(' ', 1)[0].rstrip(' -/(') + '\N{HORIZONTAL ELLIPSIS}'


def heading(page, running):
    for line in page.get_text(sort=True).splitlines():
        line = clean(running.sub(' ', clean(line)))
        if line and not HEADER.match(line) and len(line) > 3:
            return short(line.capitalize() if line.isupper() else line)
    return 'Diagram'


def main(manual_id, src):
    m = MANUALS[manual_id]
    running = re.compile(m['running'], re.I)
    root = Path(__file__).resolve().parent.parent
    doc = pymupdf.open(src)

    order = []  # source pages, each once, in category order
    for _, _, _, pages in m['categories']:
        for p, _ in pages:
            if p not in order:
                order.append(p)

    out = pymupdf.open()
    for p in order:
        out.insert_pdf(doc, from_page=p - 1, to_page=p - 1)
    asset = root / 'assets' / 'iveco' / f'{manual_id}.pdf'
    asset.parent.mkdir(parents=True, exist_ok=True)
    out.save(asset, garbage=4, deflate=True, clean=True)

    index = {p: i + 1 for i, p in enumerate(order)}  # source page -> page in the bundled PDF
    texts = {p: clean(running.sub(' ', clean(doc[p - 1].get_text()))) for p in order}

    cats = []
    for cid, title, sub, pages in m['categories']:
        items = []
        for p, t in pages:
            if not t:
                t = heading(doc[p - 1], running)
                if re.match(r'(Pin-out|Pin|Figure)\b', t) and items:  # pin table continuing the previous page
                    t = items[-1]['t'].rstrip('\N{HORIZONTAL ELLIPSIS}') + ' (pin-out)'
            items.append({'t': t, 'p': index[p], 'm': p})
        cats.append({'id': cid, 'title': title, 'subtitle': sub, 'items': items})

    # code / connector name on one line, its description on the next
    codes = {}
    for p in m['code_pages']:
        lines = [clean(l) for l in doc[p - 1].get_text().splitlines() if clean(l)]
        for a, b in zip(lines, lines[1:]):
            if re.fullmatch(r'[0-9]{2,3}[0-9x]{2,3}(?:/\d)?|ST[A-Z0-9]*|JC\d|XXXX\d', a) and not re.fullmatch(r'[0-9x]{5}|ST\w*|JC\d', b):
                codes.setdefault(a, b)

    data = {
        'pages': len(order),
        'categories': cats,
        'codes': [{'c': c, 'd': d} for c, d in sorted(codes.items())],
        'text': [{'p': index[p], 'x': texts[p]} for p in order],
    }
    name = ''.join(w.capitalize() for w in re.split(r'[-_]', manual_id))
    ts = root / 'src' / 'lib' / 'iveco' / f'{manual_id}.ts'
    ts.parent.mkdir(parents=True, exist_ok=True)
    ts.write_text(
        f'// Generated by scripts/extract-iveco-manual.py from the {m["source"]}.\n'
        '// Do not edit by hand.\n'
        "import type { ManualData } from './types';\n\n"
        f'export const {name}: ManualData = {json.dumps(data, ensure_ascii=False, separators=(",", ":"))};\n',
        encoding='utf-8',
        newline='\n',
    )
    print(f'{manual_id}: {len(order)} pages -> {asset.name} ({asset.stat().st_size // 1024} KB); '
          f'{len(codes)} codes; {ts.stat().st_size // 1024} KB data')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])

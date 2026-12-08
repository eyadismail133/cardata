# Auto Tech Data App — Feasibility & Product Study

**Goal:** a mobile app for technicians and engineers: **Make → Model → Year → (Engine/Trim)**, then everything available for that car, with **wiring diagrams** as the main feature. Also: repair procedures, DTCs, component locations, connector pinouts, fuse/relay boxes, specs, and TSBs.

**Sources reviewed (December 2026):** LEMON Manuals (+ CHARM), kolhosniki.ru, jdmfsm.info.

---

## 1. Executive summary (read this first)

| | Finding |
|---|---|
| ✅ Technically | All three sites can be indexed. Their data maps cleanly to a Make → Year → Model → Section tree. |
| ❌ Legally | **None of the three sites owns its content.** They host copied OEM manuals and copied commercial databases (Alldata, Mitchell, Toyota EWD, ELSA, WIS). LEMON itself publishes **cease-and-desist letters from Mitchell1 and Toyota**. kolhosniki.ru has a copyright-holder takedown page and asks people **not to scrape it**. |
| ⚠️ Consequence | An app that copies or rehosts this content will be removed from the Google Play and Apple App Store after the first DMCA complaint, and it exposes you to lawsuits. That is how this product fails. |
| ✅ Recommendation | Build the **same user experience** on a legal data stack: (1) open government data for the vehicle catalogue, VIN, recalls, and DTCs; (2) a **licensed** wiring and repair data feed (e.g. HaynesPro/WorkshopData, MOTOR) for the paid tier; (3) a **"bring-your-own-manuals" library** so each technician can import the PDFs and images they have, and the app organizes them by car; (4) community notes and pinouts written by users. |

The rest of this document explains why, and gives the full design.

---

## 2. Source analysis

### 2.1 LEMON Manuals (`lemon-manuals.la`, mirrors `.org.ua`, `.gy`)
- **What it is:** the "Liberated Excellent Manuals ONline" collection, successor to Operation CHARM. It covers 1960–2025, about 80 makes.
- **Structure (verified):**
  ```
  /Toyota/                         → list of years 1960–2025
  /Toyota/2012/                    → models, split into 2 databases:
        LEMON (retrieved late 2025, good for new cars)
        CHARM (from 2013 DVDs, good for ≤2011)
  /Toyota/2012/Corolla L4-1.8L (2ZR-FE)/
        Repair and Diagnosis | Parts and Labor | Download .zip
  .../Repair and Diagnosis/
        DTCs, Relays & Modules, Sensors & Switches, Maintenance, Engine,
        Powertrain Mgmt, Transmission, Brakes, Starting & Charging,
        Power & Ground Distribution, Steering/Suspension, HVAC, Restraints,
        Body, Lighting, Instrument Panel, Wipers, Locations, **Diagrams**,
        Specifications, TSBs …
  ```
- **Format:** HTML pages with embedded diagram images. Each vehicle can be downloaded as a .zip, and a 1.1 TB torrent of everything exists.
- **Legal status:** the data comes from Mitchell1 / ALLDATA-style commercial databases. Its own About page links to **C&D letters from Mitchell1 and Toyota**. The domains keep changing because they get taken down. **Not usable as an app source.**

### 2.2 kolhosniki.ru
- **What it is:** a hobby portal with free online viewers of **dealer/commercial software**: Toyota+Lexus EWD (2004–2024), Mitsubishi TIS, Nissan TIS, Land Rover/Jaguar TIS, Ford TIS (≤2011), Opel TIS 2000, PSA ServiceBox (Peugeot/Citroën wiring), Porsche POSES, FCA (Jeep/Chrysler) wiring, Alldata (2014), Mitchell onDemand (2015). Partner site superetka.com has ELSA, ETKA, Mercedes WIS, and KIA GDS wiring.
- **Other tools:** brake-disc selection, VAG gearbox codes, VAG VIN decoder, gear-ratio calculator.
- **Format:** interactive web viewers, optimized for phones, behind a login. Some content is ad-supported or paid.
- **Legal status:** all content is copied OEM software. The site has a **"Right owner" takedown page** under Russian law 149-FZ. Its Toyota page explicitly says to stop downloading the site, or the site will become paid for everyone. Automated access is blocked (HTTP 403). **Not usable as an app source.**

### 2.3 jdmfsm.info (`/Auto/Japan/Toyota/`)
- **What it is:** a donation-funded archive of Japanese-market factory service manuals.
- **Structure (verified):** `Brand / Model / Generation (chassis + years) / Manual folder`.
  Example: `Toyota / Corolla / E210 Corolla (2018-) / 2018-2022 Corolla Auris … Service Manual (N00330)`.
  Toyota has 46 models, plus `--Engines--` and `--Transmissions--` folders. Land Cruiser has 14 generations (BJ → J300).
- **Format:** an Apache directory listing of files (PDF/HTML manual sets). A full archive costs a €5 donation.
- **Legal status:** Toyota's copyrighted FSMs, uploaded by users. No license is stated. **Not usable as an app source.** The **taxonomy idea is useful**, though: chassis codes (E210, J200…) matter to technicians more than years.

### 2.4 What we take from them (ideas, not data)
1. **Navigation:** Make → Year → Model + **engine code** (LEMON) and **chassis code** (jdmfsm). Engine and chassis codes are needed: one "2012 Corolla" has 2 engines and different wiring.
2. **Section taxonomy:** LEMON's "Repair and Diagnosis" tree is a good standard index (see §5).
3. **Mobile wiring viewer:** kolhosniki shows that technicians want wiring on the phone, zoomable, at the car.
4. **Offline download per vehicle:** LEMON's per-car .zip is the right model for workshops with poor internet.

---

## 3. Legal data stack

### Tier 0 — Free and open (use from day 1)
| Data | Source | Notes |
|---|---|---|
| Makes, models, years, VIN decode | **NHTSA vPIC API** (`vpic.nhtsa.dot.gov/api`) | Free US government data. Covers all vehicles sold in the US. |
| Recalls, complaints, investigations | **NHTSA Recalls / Complaints API** | Free. |
| Manufacturer communications / TSB summaries | **NHTSA "Manufacturer Communications"** documents | Public PDFs per recall/campaign. |
| Specs, engine, fuel economy | **EPA fueleconomy.gov web services** | Free. |
| Generic OBD-II DTC list (P0xxx, etc.) | Write it yourself from public knowledge. Code meanings are facts. Don't copy someone's text verbatim. | Covers about 70% of everyday diagnosis. |
| Non-US models (Gulf, Egypt, Japan, EU) | Build your own catalogue table seeded from Wikipedia/Wikidata (CC BY-SA, keep attribution) | Needed for the Middle East market. |

### Tier 1 — Licensed professional data (the "Pro" tier)
These companies **sell API/data licences** for wiring diagrams, procedures, and pinouts:
- **HaynesPro / WorkshopData** (TecAlliance group): wiring diagrams, fuse/relay locations, maintenance, repair times, and EU + Asian coverage. Available as an API for app makers. **Best fit for Egypt/Middle East/EU vehicles.**
- **MOTOR Information Systems:** OEM wiring diagrams and repair data licensed to software vendors. US-centric.
- **Autodata (Solera)**, **Mitchell 1**, **ALLDATA**, **Identifix:** mostly sold to end users. Ask about OEM/partner licensing.
- **OEM portals** (techinfo.toyota.com, ServiceNet, etc.): in the US (Right-to-Repair / NASTF) and the EU (Regulation 2018/858, the RMI obligation), OEMs must sell access to independent workshops. You **cannot redistribute** it, but the app can deep-link to it so the technician logs in with their own subscription.

Cost: usually a per-user or per-lookup revenue share, so the app needs a subscription model (§8).

### Tier 2 — Bring Your Own Library (the key feature)
Many technicians already have PDFs, EWD folders, and photos. The app gives them:
- **Import** of PDF/JPG/PNG/HTML/zip from files, a cloud drive, the camera, or a share sheet.
- **Auto-tagging** to Make/Model/Year/Engine, with suggestions from the file name, PDF metadata, and OCR of the first page.
- Full-text search across their own library (OCR).
- Files stay **private** to the user or the workshop. The app does not publish them, so the platform is not a distributor.

This gives users "all my wiring in one place, by car" without you hosting copyrighted material.

### Tier 3 — Community content (original work)
- **Pinout cards** written by users (ECU connector, pin, wire colour, signal, expected voltage). These are facts plus the user's own measurements.
- **Fix notes / known issues** ("2014 Hilux 1KD: P0093 → check fuel filter housing O-ring").
- **Own photos** of fuse boxes and component locations taken by technicians.
- Needs moderation, reputation, a report button, and a DMCA/takedown process, so uploaded scans of OEM pages get removed.

---

## 4. App navigation (the flow you asked for)

```
Home ─┬─ Scan VIN (camera/OCR)  ──────────────┐
      ├─ Recent vehicles / Workshop jobs       │
      └─ Browse:                               ▼
          Make → Model → Year → Engine/Chassis code → VEHICLE HUB
```

**Vehicle hub (tabs):**
1. ⚡ **Wiring** — systems list (Engine mgmt, Starting/Charging, Power/Ground, Lighting, ABS, SRS, CAN bus, HVAC, Body…) → diagram viewer
2. 🔌 **Connectors & Pinouts** — ECU/BCM connector faces, pin tables
3. 📍 **Component locations** — photos/diagrams
4. 🧯 **Fuses & Relays** — box layouts, ratings
5. 🩺 **DTCs** — search code → meaning, likely causes, test steps, related wiring
6. 🔧 **Procedures** — repair/R&R, maintenance, resets (service light, throttle relearn)
7. 📏 **Specs** — torque, fluids & capacities, sensor values, tightening sequences
8. 📢 **Recalls & TSBs**
9. 📁 **My files** — the technician's own imported manuals for this car
10. 💬 **Community notes**

---

## 5. Data model (core)

```
Make(id, name, logo)
Model(id, make_id, name, market[])                 # e.g. "Corolla", [GCC, EG, US, JDM]
Generation(id, model_id, chassis_code, year_from, year_to)   # E210 2018–
Variant(id, generation_id, engine_code, displacement, fuel, transmission, drive, body)
VinPattern(variant_id, wmi, vds_pattern, year_code)

DocumentNode(id, variant_id|generation_id, parent_id, section, title, type, source, license)
    section ∈ {wiring, connector, location, fuse_relay, dtc, procedure, spec, tsb, recall, note}
    type    ∈ {svg, image, pdf, html, structured}
    source  ∈ {open_gov, licensed_haynespro, licensed_motor, user_private, community}
Asset(id, node_id, url, mime, pages, size, sha256, offline_pack_id)

DTC(code, system, generic_meaning, make_specific_meaning?, variant_ids[])
Pinout(connector_id, pin, wire_color, circuit, signal, nominal_value, notes)
Connector(id, variant_id, name, location, pin_count, image_asset)
Circuit(id, variant_id, name)                      # for "trace this wire"
CommunityPost(id, variant_id, author, body, votes, status)
```

Notes:
- Attach documents at the **Generation** level and override at **Variant**. Most wiring is shared across years of the same chassis.
- Keep `source` + `license` on every node, so you can always prove where content came from and remove it fast.

---

## 6. Wiring viewer — the professional feature set

| Feature | Why technicians need it |
|---|---|
| Vector (SVG) or high-res tiled images, smooth pinch-zoom, offline | Readable at the car, in a pit, with no signal |
| **Tap a wire → highlight the whole circuit** across pages | The #1 time saver. Needs structured or SVG data (licensed feeds provide it). |
| Wire-colour legend with local abbreviations (Toyota `B-W`, VAG `sw/rt`, Euro DIN) | Colour codes differ by OEM |
| Tap a connector → pinout table + connector face photo | Back-probing |
| Tap a component → location photo | Finding it on the car |
| Ground points & splice list | Most electrical faults are grounds |
| Search by component, circuit, pin, or DTC | Speed |
| Annotate (pen, highlighter, "measured 4.8 V here") and save to the job | Shop records |
| Measurement mode: expected voltage/resistance per pin | Diagnosis |
| Share a snippet to a colleague (inside the workshop account) | Team work |
| Dark mode, large-touch mode (gloves) | Workshop reality |
| Arabic/English/Russian UI, RTL support | Target market |

For user-imported PDFs: a fast PDF viewer, OCR search, page bookmarks, and the same annotation layer.

---

## 7. Technical architecture

```
 Mobile app (Flutter — one codebase, Android + iOS; strong PDF/SVG libs; Arabic RTL)
   ├─ Local DB: SQLite/Drift (catalogue, bookmarks, offline packs)
   ├─ Viewers: pdfrx / Syncfusion PDF, flutter_svg, tiled image viewer
   ├─ VIN scan: camera + ML Kit text recognition
   └─ Offline packs: per-vehicle download (like LEMON's .zip)
          │ HTTPS / JWT
 Backend API (NestJS or FastAPI)
   ├─ PostgreSQL (catalogue, documents, users, workshops, community)
   ├─ Search: Meilisearch / OpenSearch (DTC, components, OCR text)
   ├─ Object storage: S3/R2 + CDN (images, SVG, user files: private buckets)
   ├─ Ingest workers: NHTSA vPIC sync, EPA sync, licensed-feed adapters
   ├─ OCR pipeline for user uploads (Tesseract / cloud OCR)
   └─ Moderation + takedown queue
 Licensed provider APIs (HaynesPro / MOTOR) → proxied, cached per licence terms
```

**Do not build:** scrapers for LEMON, kolhosniki, jdmfsm, or any mirror; a torrent import of the LEMON archive; or hosting of OEM PDFs.

---

## 8. Business model

| Plan | Content |
|---|---|
| **Free** | Catalogue, VIN decode, recalls, generic DTCs, community notes, own-file library (limited storage) |
| **Pro (technician)** | Licensed wiring + pinouts + procedures, unlimited library, offline packs, annotations |
| **Workshop** | Multi-seat, job cards linked to vehicles, shared library inside the shop, priority data |

The licensed-data cost is passed through. Price the Pro plan after you get quotes from HaynesPro/MOTOR.

---

## 9. Roadmap

| Phase | Duration | Deliverable |
|---|---|---|
| 0. Discovery | 2 wks | Contact HaynesPro/WorkshopData and MOTOR for API pricing and coverage for your markets. Pick a launch market (e.g. Egypt + GCC). |
| 1. MVP | 8–10 wks | Catalogue (vPIC + own non-US table), VIN scan, generic DTC base, recalls, **Bring-Your-Own-Library** with auto-tagging + PDF/image viewer + annotations, offline. |
| 2. Pro data | 6–8 wks | Licensed wiring integration, interactive viewer (circuit highlight, connector → pinout), subscriptions. |
| 3. Community | 4–6 wks | Pinout cards, fix notes, moderation, takedown workflow. |
| 4. Workshop | 4–6 wks | Teams, job cards, shared libraries, web dashboard. |
| 5. Extras | ongoing | OBD-II Bluetooth (ELM327) live data and code reading linked to the DTC page; AI assistant over licensed and own docs. |

---

## 10. Risks

| Risk | Mitigation |
|---|---|
| Copyright / store takedown | Legal data only; `source`+`license` per document; takedown process; user files private |
| Licensed data cost | Subscription tiers; start with one provider and one market |
| Coverage gaps (Chinese brands popular in Egypt/GCC: Chery, MG, Geely, BYD) | Ask providers about their coverage; community pinouts; BYO library |
| Wrong data → wrong repair | Show the source on every page; community "verified by N techs"; disclaimer |
| Offline storage size | Per-vehicle packs, delta updates, compressed SVG |

---

## 11. Next decisions needed from you
1. **Launch market** (Egypt? GCC? worldwide?). This decides which licensed provider fits.
2. **Platform:** Flutter (recommended) or native.
3. **Budget for licensed data:** this decides whether the Pro wiring tier is in the MVP or phase 2.

---

### Sources checked
- https://lemon-manuals.la/ , /Toyota/2012/ , /about.html (C&D letters, torrent, mirrors)
- https://charm.li/ (Operation CHARM, 1982–2013; was returning 502 during this study)
- https://www.kolhosniki.ru/ and /toyota (tool list, copyright page, anti-scraping note)
- https://jdmfsm.info/Auto/Japan/Toyota/ (model and generation structure, donation model)
- NHTSA vPIC: https://vpic.nhtsa.dot.gov/api/ · EPA: https://www.fueleconomy.gov/feg/ws/

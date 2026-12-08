# AutoTech Data (Android APK)

Workshop app: **Make → Model → Year (+ engine code) → vehicle page**.

| Feature | Works offline? |
|---|---|
| My garage (saved vehicles) | ✅ |
| Offline library per car: import PDFs, images, ZIP manuals; take photos; files grouped by Wiring / Connectors / Fuses / Locations / DTC / Procedures / Specs / Manuals | ✅ stored on the phone |
| In-app browser to LEMON / CHARM / JDM FSM / Kolhosniki, opened at the selected car. **⬇ Save** keeps the current page (with images) or a PDF/ZIP/image link in that car's library | Saved items: ✅ |
| Generic OBD-II trouble codes with "check first" hints | ✅ |
| Notes & pinout tables per car | ✅ |
| Make/model lists, VIN decode, recalls (NHTSA) | Cached after the first load |

ZIP manuals (e.g. LEMON's per-car "Download .zip") are extracted automatically. ZIPs with HTML pages open as a browsable offline manual. PDFs open in the phone's PDF viewer.
Site addresses can be changed in ⚙ Settings when a site moves to a new domain.

## Develop
```
npm install
npm run web            # quick UI preview in the browser (browser/WebView/files are phone-only)
npm run typecheck && npm run lint
```

## Build the APK

**Option A: Expo cloud build (no Android SDK needed, free account)**
```
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile apk
```
When it finishes, download the `.apk` from the link it prints. Install it on the phone with "Install unknown apps" allowed.

**Option B: local build (needs Android SDK + JDK 17/21)**
```
npx expo prebuild -p android
cd android && gradlew assembleRelease
```
Output: `android/app/build/outputs/apk/release/app-release.apk`

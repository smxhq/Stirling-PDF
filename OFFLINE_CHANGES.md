# Change summary

The implementation is on `offline-local`. The explicit offline target is permanent local-only.
The original network-enabled products remain in the repository and do not inherit its guarantees.

## Architecture

- The MIT core editor supplies the existing interface and browser PDF libraries. The separately
  licensed desktop and hosted layers are excluded from the offline dependency graph.
- Instead of a configured remote or loopback server, an Axios adapter sends structured commands
  and file bytes over IPC. The worker accepts specific commands, never a URL to fetch. Commands
  use fixed subprocess argument arrays, private temporary directories and locally installed tools.
  Large files incur base64 and memory overhead. A worker exits after each request.
- The Linux fallback runs a dedicated Chromium profile from Node through Playwright's pipe.
  It fulfills a virtual origin from the package. It includes no HTTP listener. The independent
  Tauri shell uses the same worker over native commands and remains unbuilt.
- Both launchers install a Linux process filter before starting the UI. The production Chromium
  launcher keeps browser sandboxing. No runtime toggle enables remote access or installs missing data.
- PostHog, Scarf, Google and Microsoft cloud pickers, updater, hosted account and billing flows,
  remote servers, AI, mobile transfer and server reporting are excluded or unreachable.
  Original Java services and dependency declarations stay intact for other builds. Their JARs,
  SDKs and scheduled jobs are absent from this package. No upstream license enforcement was patched.
- Reused local fonts, translation files, HarfBuzz, PDFium, PDF.js, worker and CMap resources.
  Added the system Tesseract English data and Node runtime to the generated package. No npm dependency
  was added. The fallback now depends on Debian's Chromium, Python, Pillow, ReportLab, pikepdf,
  Poppler, Tesseract, Ghostscript and libseccomp. The native crate uses Tauri and serde_json.

## Known limitations

The required Java converter was absent from the Gradle cache. The replacement supports a subset of
the Java API. The availability list includes 29 of 63 original registry entries. See OFFLINE_AUDIT.md
for the full mapping. Some local tools, advanced modes and formats are missing. Existing complex
PDFs can lose metadata, interactive content, links, signatures or layout after rewriting. Preserve
originals. Do not rely on this build for security-sensitive redaction, signature validation, archival
conformance or lossless preservation. Visual signatures and cryptographic signatures are different.
Some original strings, dependency URL constants, inactive chunks, license references and disabled
controls remain. Browser controls are visible in the fallback. A sandbox denial does not prove a
third-party library had no intent to connect.

## Implementation files

- frontend/.gitignore
- frontend/offline/README.md
- frontend/offline/check_bundle.py
- frontend/offline/desktop.mjs
- frontend/offline/disabled.ts
- frontend/offline/edition.ts
- frontend/offline/launch.py
- frontend/offline/package.sh
- frontend/offline/policy.js
- frontend/offline/smoke.mjs
- frontend/offline/test_worker.py
- frontend/offline/transport.test.mjs
- frontend/offline/transport.ts
- frontend/offline/tsconfig.json
- frontend/offline/verify.sh
- frontend/offline/worker.py
- frontend/src-tauri/offline/Cargo.toml
- frontend/src-tauri/offline/build.rs
- frontend/src-tauri/offline/src/main.rs
- frontend/src-tauri/offline/tauri.conf.json
- frontend/src/editor/core/components/shared/config/configSections/AboutSection.tsx
- frontend/src/editor/core/components/shared/quickNav/QuickNavRailContainer.tsx
- frontend/src/editor/core/components/tools/addPassword/AddPasswordSettings.tsx
- frontend/src/editor/core/components/tools/addWatermark/WatermarkFormatting.tsx
- frontend/src/editor/core/components/tools/addWatermark/WatermarkTypeSettings.tsx
- frontend/src/editor/core/components/tools/compress/CompressSettings.tsx
- frontend/src/editor/core/components/tools/crop/CropSettings.tsx
- frontend/src/editor/core/components/tools/flatten/FlattenSettings.tsx
- frontend/src/editor/core/components/tools/ocr/LanguagePicker.tsx
- frontend/src/editor/core/components/tools/ocr/OCRSettings.tsx
- frontend/src/editor/core/components/tools/redact/RedactModeSelector.tsx
- frontend/src/editor/core/components/tools/reorganizePages/ReorganizePagesSettings.tsx
- frontend/src/editor/core/data/useTranslatedToolRegistry.tsx
- frontend/src/editor/core/hooks/tools/redact/useRedactParameters.ts
- frontend/src/editor/core/hooks/useEndpointConfig.ts
- frontend/src/editor/core/services/failureReporting.ts
- frontend/src/editor/core/services/signatureStorageService.ts
- frontend/src/editor/core/tools/Merge.tsx
- frontend/src/editor/core/tools/Split.tsx
- frontend/vite.config.ts

## Windows x64 installer

The Windows target uses the same core editor and policy script. The Vite plugin
selects a local TypeScript implementation in `frontend/offline/windows` and checks
that it is present only in this target. The adapter uses the existing PDF library,
PDF.js and JSZip in the editor process. It never passes documents to the launcher.
Linux keeps its Python worker and seccomp policy.

The installer embeds the static resources in a .NET Framework executable, adds a
Start menu shortcut and provides an uninstall script. The launcher serves read-only
assets on IPv4 loopback and opens Edge with a dedicated profile. See the Windows
README for supported operations. This package omits OCR, compression, embedded
image extraction, password operations, flattening and repair. The available
conversion, splitting, crop and watermark options are limited.

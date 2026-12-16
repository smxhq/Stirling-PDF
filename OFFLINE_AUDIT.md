# Offline audit • Stirling PDF 3.6.1

## Baseline and scope

The checkout started clean on `work`, identical to local `origin/main` at
`ab29409f369e4fadf6c7642a43a44934c7997195`. The new branch is `offline-local`.
Both `build.gradle` and `frontend/src-tauri/tauri.conf.json` declare 3.6.1.
There was no independent upstream ref or release tag to establish a full diff against Stirling-Tools.
The local tracking ref belongs to the supplied smxhq fork.

The original desktop builds React with Vite, using the desktop → cloud → proprietary → core override order.
It can perform work directly in the webview, dispatch to a bundled JVM over loopback or route to an
external service depending on the connection and tool. `frontend/src/processor/desktop` also selects
a processor edition by connection. `frontend/src-tauri/src/commands/backend.rs` locates a JRE and
JAR, runs Spring Boot and monitors readiness. Java 25, Gradle 9.7.1 and Spring Boot 4.1.2 build
common and app/core with optional proprietary and SaaS functionality. The Java pipeline uses
PDFBox, JPDFium, Stirling Office Convert and external executables. A supported server, container
or upstream desktop installation has a different trust boundary from this package.

No Internet service is essential to processing local PDF bytes. Some functionality depends on
**local software missing from this build**. See the engine and compatibility tables below.
The root LICENSE assigns separate terms to editor desktop/cloud/proprietary/SaaS, processor,
app/proprietary, app/saas and engine. The new build uses the core editor and a separate local
host. It excludes the restricted application layers and makes no changes to license checks.

## Network paths found

Paths below use these directory prefixes. Identifiers after a filename identify the entry point or topic.
All listed external paths are unnecessary for local PDF processing. Exclusion refers only to the
offline target. This is a source and artifact review with sampled execution, not an exhaustive
proof for every dependency, configuration or untested tool.

| Prefix | Directory |
|---|---|
| R | frontend/src-tauri/src |
| E | frontend/src/editor/core |
| D | frontend/src/editor/desktop |
| J | app/common/src/main/java/stirling/software/common |
| S | app/core/src/main/java/stirling/software/SPDF |
| P | app/proprietary/src/main/java/stirling/software/proprietary |
| A | app/saas/src/main/java/stirling/software/saas |

| Path and symbol | Trigger, destination and purpose | Offline action |
|---|---|---|
| R/lib.rs, R/commands/updater.rs `check_for_update`, `download_and_install_update`, D/services/desktopUpdateService.ts | Tauri updater initialized in the original desktop. Release checks and installation use github.com/Stirling-Tools/Stirling-PDF/releases/latest/download/latest.json and linked assets | No updater dependency, endpoint, installer or update artifact in the separate host |
| frontend/src-tauri/capabilities/default.json, R/lib.rs | Wildcard HTTP(S) fetch permissions, shell, opener, deep links, HTTP plugin and picker navigation | Exclude original permissions and plugins. Use isolated local IPC only |
| R/commands/connection.rs, R/commands/auth.rs, D/services/connectionModeService.ts `ConnectionModeService`, D/services/tauriHttpClient.ts, D/services/selfHostedServerMonitor.ts | Profiles, health probes, token refresh, remote server traffic to SaaS or a user URL including LAN hosts | Exclude entire layer. No server setting or token store |
| R/commands/backend.rs `start_backend`, `cleanup_backend`, R/commands/local_proxy.rs `proxy_local_pdf_request`, D/services/tauriLocalProxy.ts | Java startup and loopback PDF requests | Replace with one worker per operation, no listener |
| D/services/authService.ts, D/services/saasAppConfigService.ts, D/services/billing.ts, frontend/src/editor/cloud/services/billing.ts | Login, hosted flags, subscription and usage requests when connected | Excluded along with processor, cloud and SaaS |
| E/services/apiClientConfig.ts `getApiBaseUrl`, E/services/apiClientSetup.ts, E/hooks/useBackendProbe.ts | VITE_API_BASE_URL, window override, browser ID, status and login probes | Replace Axios dispatch with an IPC adapter, no browser ID, reject alternate origins. Raw web requests constrained separately |
| E/components/startup/StartupPrompts.tsx, E/hooks/usePosthogTracking.ts, E/services/analytics.ts, E/hooks/useCookieConsentInitialization.ts | Startup consent and lazy posthog-js using VITE_PUBLIC_POSTHOG_HOST, upload and tool capture | Exclude prompt, SDK and capture path. No environment key injection |
| E/hooks/useScarfTracking.ts, E/utils/scarfTracking.ts `firePixel`, E/hooks/useUrlSync.ts | Navigation pixel to static.scarf.sh | Replace pixel emitter and omit startup tracking |
| E/api/toolRecommendations.ts `recordToolUsage`, E/services/toolUsageTracker.ts, E/services/failureReporting.ts | Completion, failure and deletion reports to proprietary recommendations and file-run-events | Exclude API and return before reporting. Local UI completion state remains |
| E/services/updateService.ts `UpdateService`, E/components/shared/UpdateStartupPopup.tsx, E/components/shared/config/configSections/preferences/SoftwareUpdatesCard.tsx | Startup or manual checks against supabase.stirling.com/functions/v1/updates and raw.githubusercontent.com | Exclude service and both controls |
| E/services/googleDrivePickerService.ts, E/services/oneDrivePickerService.ts, E/services/oneDriveSave.ts | File import, reconnect and upload via accounts.google.com, apis.google.com, www.googleapis.com, login.microsoftonline.com, graph.microsoft.com, onedrive.live.com or tenant URL | Picker and save seams removed. No MSAL redirect page |
| E/services/signatureStorageService.ts `_performDetection`, E/services/serverStorageUpload.ts, E/services/fileSyncService.ts, E/services/notifications.ts | Signature probe, storage sync and notification APIs on configured server | Signatures use local storage. Server operations absent from worker allowlist |
| E/pages/MobileScannerPage.tsx, E/pages/MobileSignPage.tsx | Cross-device sessions and uploads | Exclude pages and mobile transfer. No peer connection interface |
| E/hooks/useFeedback.ts, E/hooks/useOpenFeedback.ts, E/platform/openExternal.ts, E/utils/externalUrl.ts, E/components/viewer/LinkLayer.tsx, E/tools/formFill/FormFieldOverlay.tsx | Feedback URL, support, documentation, external hyperlinks including untrusted PDF actions | No feedback or opener implementation. Guard navigation and new windows. Restrict ordinary and auxiliary link clicks |
| E/hooks/useManifestUrl.ts, E/services/retireLegacyFolderWorker.ts, frontend/public/mockServiceWorker.js | Manifest retrieval and old worker cleanup, test interception | Local manifest, dedicated profile, no mock worker, Chromium service workers blocked |
| E/services/wasmPrecompiler.ts, E/workers/initWorkerPdfium.ts, E/services/fontBaseUrl.ts, E/tools/pdfTextEditor/util/fallbackFont.ts, E/i18n/tomlBackend.ts | PDFium WASM, font fallback and locale fetch at runtime | Local copied assets, same-origin CSP and resource-only handler. Missing assets receive 404 |
| E/components/viewer/useViewerReadAloud.ts | Platform speech engine may use remote voices | Disable synthesis in offline bootstrap. Local speech also lost |
| J/configuration/PostHogConfig.java `postHogClientFactory`, PostHogClientFactory.java, PostHogLoggerImpl.java, J/service/PostHogService.java | Bean creates HttpSender using posthog.host (eu.i.posthog.com). Constructor calls captureSystemInfo, lazy client queues events, @PreDestroy shutdown | Entire JVM and Java SDK absent. A server config switch alone would leave this path available |
| S/service/PdfMetricsService.java `flushMetrics`, S/service/MetricsAggregatorService.java `aggregateAndSendMetrics`, S/controller/api/pipeline/PipelineController.java and PipelineDirectoryProcessor.java | Two-hour scheduled metrics and pipeline events call PostHogService.captureEvent | Not packaged |
| S/config/AppUpdateService.java `shouldShow`, S/service/ApiDocService.java, J/service/InternalApiClient.java `post` | Display setting only, local OpenAPI read and internal pipeline calls respectively | No Spring context or calls |
| S/config/TelegramBotConfig.java, S/service/telegram/TelegramPipelineBot.java | Telegram polling, sending and receiving files when configured | No bot or external pipeline |
| S/controller/api/security/TimestampController.java, S/pdf/signature/TSAClient.java, S/service/CertificateValidationService.java | User-configured TSA or DigiCert, Sectigo, SSL.com, FreeTSA, MeSign. Trust list and certificate validation may require external material | No timestamp, validation or certificate service. Visual signatures remain |
| P/security/configuration/ee/KeygenLicenseVerifier.java, P/security/oauth2/OAuth2Configuration.java, P/security/supabase/SupabaseEndpoints.java, A/security/SupabaseSecurityConfig.java | api.keygen.sh, identity providers, configured Supabase project | Exclude licensed and login editions |
| P/cluster/s3/S3Clients.java, P/connectedaccount/GoogleOAuthClient.java, P/policy/google/GoogleEndpoints.java, P/policy/microsoft/GraphEndpoints.java, P/security/service/EmailService.java, P/integration/api/ExternalApiPaths.java | Configured S3, SMTP, OAuth, Graph, Drive and external HTTP integrations | No connectors, mail or webhook dispatch |
| P/formdetection/service/FormDetectionModelManager.java, P/service/AiEngineClient.java, A/ai/service/AiProxyService.java, engine/src/stirling/services/tracking.py `setup_posthog_tracking` | Model download from huggingface.co, AI gateway/provider calls and Python tracking | No model downloader, AI engine, remote detection or Python tracking package |
| frontend/offline/desktop.mjs, offline/launch.py, offline/worker.py | Chromium network service probes, local rendering, OCR and conversion subprocesses | Launch under inherited Linux seccomp before Node starts. No IP sockets. Remaining denied requests documented in OFFLINE_VERIFICATION.md |

## Build and artifact findings

- `frontend/package-lock.json`, `frontend/src-tauri/Cargo.lock`, Gradle and the upstream installers include network-capable dependencies. The shared lockfiles remain for other editions. The offline Vite plugin checks the actual Rollup module graph. A network-capable library alone does not prove a request.
- The original `.github/workflows/tauri-build.yml` provisions Rust, system packages, JDK/JRE and backend resources. The upstream Tauri config lists deb/rpm/AppImage, dmg/app and MSI. `docker/compose/docker-compose.yml` runs a server. None of these original outputs inherits the offline policy.
- Build inputs can come from npm, Maven Central, maven.stirlingpdf.com, Gradle, GitHub, crates.io and Debian. The tested fallback builds with installed npm dependencies and local OS files. It needs neither Gradle nor a remote server at runtime.
- The compiled JS contains jsDelivr defaults inside EmbedPDF/PDFium. Local WASM and font URLs are supplied. External fallbacks are prohibited by CSP and the host. The trace cannot certify every script or language path. Timestamp presets belong to excluded tools. The splitter divider URL belongs to a disabled mode. SVG/XML namespace URIs, project and dependency license links, documentation, parser fixtures and error help URLs are data or user links, not observed startup calls. The bundled Node automation library itself contains browser provisioning and tooling code. The launcher selects the system executable directly and never runs its installer.
- Linux AF_UNIX still permits local services and display IPC. The filter cannot control another process acting on a request, inherited descriptors, network-mounted storage or a compromised OS. Use local disks, a dedicated user, external egress controls and an isolated VM without network adapters for sensitive data.

## Feature and engine matrix

Results distinguish packaged UI execution from worker-only output checks. All original tool IDs are grouped here. None of the retained tools requires a remote application service. Optional steps within a tool may differ.

| Feature or registry IDs | Original engine and dependency | Offline implementation | Result |
|---|---|---|---|
| read, multiTool, page previews | Browser PDFium, PDF.js, EmbedPDF and page editor | Local WASM, CMaps, fonts and browser | Viewing verified, multi-tool edits not tested |
| merge | Java merge-pdfs | pikepdf in worker | UI and output verified, no TOC or signature removal |
| split | Java split endpoints | Page cuts, page count or document count, ZIP | Page cuts verified. Size, chapters, sections, poster and dividers excluded |
| rotate, reorganizePages, removePages, extractPages, crop | Java general endpoints | pikepdf rotation, manual order, subsets, selected presets, manual CropBox | Worker verified for rotation, subsets, removal and crop. Cropping does not redact content |
| compress, repair, flatten | Java plus native processors | Ghostscript quality presets and pikepdf rewrite, annotation flattening | Readable compression verified. No size guarantee, line art, form-only flatten or custom DPI. Repair and flatten unverified |
| convert, extractImages | Java, Office Convert and format-specific executables | Pillow, Poppler, pdftotext, pdfimages | PNG↔PDF, text and image extraction verified in worker. Office, HTML/URL, email, archive, ebook, PDF/A and other formats excluded |
| ocr | Java invokes native OCR | Poppler and Tesseract with local data | English searchable text verified. No auto-orientation, deskew or cleanup. Force OCR replaces pages with rasterized copies |
| pdfTextEditor, addText, addImage, sign, annotate, formFill, removeAnnotations, redact | Browser text editor, EmbedPDF overlays, PDFium and optional backend | Retain client tools, local signature storage and manual redaction only | Annotation toolbar verified. Editing, forms, signing and permanent redaction output **not tested** |
| addPassword, removePassword, watermark | Java security operations | AES via pikepdf, owner password required for removal. ReportLab text overlays | Worker verified. No 40-bit encryption, image watermark or raster watermark |
| automate, compare, adjustContrast | Core orchestration, comparison workers, PDFium | Retain client processing with limited worker commands | Not tested end to end |
| timestampPdf, validateSignature, certSign, autoFormDetection, classify, devApi, devFolderScanning, devSsoGuide, devAirgapped | Trust services, certificates, detection/models, classification and documentation links | Excluded. Some could work with additional local implementations | Unavailable |
| addStamp, sanitize, unlockPDFForms, changePermissions, getPdfInfo, checkAccessibility, archivePdf, changeMetadata, editTableOfContents, autoRotate | Java/controller-specific or mixed tools | Missing equivalent local routes | Unavailable |
| scalePages, addPageNumbers, pageLayout, bookletImposition, pdfToSinglePage, addAttachments, createPortfolio, removeBlanks, removeImage, removeCertSign, autoRename, scannerImageSplit, overlayPdfs, replaceColor, showJS | Java/API-dependent transforms and analysis | Missing equivalent local routes | Unavailable |

The worker is a partial substitute for the Spring API. No full feature parity or security equivalence is claimed.

## Windows launcher and editor supplement

`frontend/offline/windows/Launcher.cs` starts a listener bound to 127.0.0.1 with
a temporary port. It accepts GET with an exact Host value and serves a fixed
dictionary from its assembly. No arbitrary filesystem path, forwarding, proxy,
upload or processing API is exposed. Other local processes can fetch the public
static assets. The launcher stops the listener when the Edge process exits.
`operations.ts` only accepts named local commands. The Windows distribution uses
the offline module restrictions, page policy and CSP. It has no Linux syscall
filter or Playwright request interceptor at runtime. Browser flags suppress some
background services but do not enforce system-wide network isolation. Edge and
Windows may still attempt external access. Use only in a disconnected environment
pending Windows traffic monitoring and isolation tests.

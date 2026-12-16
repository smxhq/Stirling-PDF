# Offline verification

**Overall status — partial. Strict zero-attempt acceptance remains unverified.**

Tested the Debian amd64 fallback from branch offline-local, implementation commit
`2e727165d`. The package SHA-256 was
`67df91c2af8a84c9c7e6e693eab1978266445c93bdd26ffabf77fc76f6ffdc36`.
The cloud machine reported disabled Internet access. Local IPC and the graphical display
were available. Tests used preinstalled Debian runtimes and no application download service.

## Results

| Check | Result |
|---|---|
| Vite production offline build and dpkg-deb | Passed. Rebuilt from local dependencies. Bundled assets and module checks passed. Nonfatal CSS highlight, chunk size and module resolution warnings remain |
| Targeted frontend tests | 31 files, 376 tests passed. Core and offline TypeScript checks and targeted oxlint passed. The task executable was unavailable so the full task frontend:check did not run |
| Adapter negative test | Passed. Rejects absolute, private, named, loopback override, scheme-relative, WebSocket and path escape cases |
| Packaged worker | Nine tests passed under strace. Confirmed page counts, page order, crop, rotation, removal, split ZIP contents, readable compressed output, text, PNG conversion and image extraction, watermark, password rejection and owner unlock, English OCR and missing language rejection |
| Fresh launch, idle, shutdown and restart | Passed in extracted package with clean home, isolated profile and system-only PATH. Loaded two local files, preview image decoded, merged and downloaded, pdfinfo confirmed two pages on both runs. Opened and closed annotation toolbar, opened Settings, idled 60 seconds on first launch. No sign-in, setup, integration or update prompt. The test also checked blocked window.open and sendBeacon calls with an invalid test host |
| Normal graphical launch | Passed on the cloud desktop with the normal Chromium sandbox. Observed PDF Library, Add Files and tools, closed with Alt+F4. First shell attempts lacked the authenticated X11 display. The successful run used the desktop session. No GUI output file test in this run |
| Installation | Extracted and ran package with dpkg-deb -x. No root installation, dependency resolution on a bare machine, or physical air-gap test |
| DNS and disconnected environment | No observed DNS destination or resolver daemon call in final traced tests. Host network policy was disabled and socket filter active. No separate DNS outage injection, physical Wi-Fi removal or unrestricted network comparison of the finished package |
| Java | Blocked. Gradle core classes failed offline on uncached com.stirling:stirling-office-convert-topdf:0.6.1. The earlier Maven request received 403. No Java test success claimed |
| Tauri | Blocked. Build stopped at cargo metadata. Cargo, Rust and WebKitGTK development files missing. No native test, installer, Windows or macOS verification |
| Untested workflows | Full text editing, saving annotations, forms, visual signatures, redaction, batch automation, complex PDFs, many optional parameters and non-English OCR. See OFFLINE_AUDIT.md for feature scope |

## Trace evidence and remediation

Used strace -f with network syscalls, including connect, sendto, sendmsg, socket and bind,
plus subprocess execution in the automated tests. The Chromium host separately intercepts
browser requests, rejects other origins and reports denied requests or missing assets in smoke
tests. A local virtual origin is used only for resource identity. No server listens on that address.

- Diagnostic Chromium before the process filter attempted UDP IPv6 connect to
  `[2001:4860:4860::8888]:443`. One observed return was ENETUNREACH. Disabling background
  networking alone was insufficient.
- An isolated OCRmyPDF run caused Tesseract version checks. A separate diagnostic of
  `tesseract --version` without the application filter showed successful local interface
  selection via UDP connect to `172.26.91.247:0` and `172.31.3.206:0`. Both count against
  the policy. Replaced the wrapper with direct recognition, Poppler rasterization and
  text-layer overlays. No IP socket calls from Tesseract remained in the final OCR trace.
- The initial merge requested recommendations and sent usage to a local unsupported IPC route.
  Excluded this module. Final smoke IPC consisted of app config, endpoint availability,
  OCR languages, merge availability and merge processing. No destination-bearing request escaped.
- An intermediate restart test waited for exactly two active files despite restoration of
  an earlier merge. Updated it to wait for the input names and check output page counts
  against the actual active files. The final run passed twice.

| Final run | IP connect/send destinations or DNS packets observed | IP socket calls |
|---|---|---|
| Fresh profile and idle | 0 | Chromium thread 12139 made 6 IPv6 datagram socket calls |
| Same-profile restart | 0 | Chromium thread 13099 made 5 IPv6 and 3 IPv4 datagram socket calls |
| Graphical startup and exit | 0 | Chromium thread 128 in desktop session made 4 IPv6 datagram socket calls |
| Worker suite | 0 | Test PID 12025 deliberately tried one IPv4 and one IPv6 stream socket to assert EPERM. No other IP socket calls |

All listed socket creation requests were denied before a destination could be supplied. No IP
connection was established, no IP bind was observed, and no external HTTP, HTTPS or WebSocket
destination was recorded. Local AF_UNIX activity is expected. These results are **not** proof of
zero attempted networking. The destination of a denied socket is unknowable from that call.
Browser-internal intentions, IPC delegates, open file descriptors and untested scenarios remain
outside this evidence. The package should stay isolated. The regression script reports denied
socket counts even if destination checks pass.

The final raw traces were generated under frontend/build/verification.4aNb4U2b/
(worker.trace, fresh.trace, restart.trace) and frontend/build/verification.mUZtPOa5/gui.trace
for the same package. They are ignored local build products. Regenerate with offline/verify.sh.
Do not distribute raw traces without reviewing them for sensitive document bytes.

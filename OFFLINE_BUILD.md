# Building and using Stirling Offline

## Tested target

Debian 13 amd64, Chromium 156, Python 3.13 from Debian, Node 24.22.3, npm 11,
libseccomp 2.6, pikepdf 9.5.2, Ghostscript 10.05.1, Poppler 25.03 and Tesseract 5.5.
This is a **partial Linux edition**. Normal upstream desktop, web, server and Docker commands
still produce their original network-capable products. Use the target below.

## Build

Use the checked-out branch. Provision these Debian packages and their dependencies from
signed installation media or a trusted build host. The build also uses Bash, GNU coreutils,
dpkg-deb and xz. Supply Node 24 for Linux x86-64 and its matching LICENSE from the same release.
The package bundles that executable, so use a trusted binary built for the target.

```sh
sudo apt-get install chromium libseccomp2 python3 python3-pikepdf python3-pil \
  python3-reportlab poppler-utils ghostscript tesseract-ocr tesseract-ocr-eng \
  fonts-dejavu-core strace dpkg-dev xz-utils
cd frontend
export NODE_LICENSE=/path/to/matching/node-distribution/LICENSE
PUPPETEER_SKIP_DOWNLOAD=true npm ci --no-fund --no-audit
bash offline/package.sh
sha256sum build/stirling-offline.deb
```

Node license discovery also supports a sibling LICENSE at the installation prefix or
a Python Playwright driver whose node executable resolves to the same binary.
The build uses the existing lockfile, core editor and checked-in metadata. Do not run
`vite dev` in offline mode. No Vite server or reverse proxy is needed.
The frontend build uses a 10 GiB Node heap ceiling. For a cache-based air-gapped rebuild,
copy a complete trusted npm cache for this OS, architecture, Node and lockfile from a
successful install, then use `PUPPETEER_SKIP_DOWNLOAD=true npm ci --offline --cache /path/to/cache --no-audit --no-fund`.
The final package build was offline with already installed node_modules. A fresh air-gapped
npm install was not independently tested. No runtime cache is required.

## Install without Internet

The .deb contains the built UI, fonts, WebAssembly, PDF.js data, Node, Playwright Core,
the local launcher and worker, English traineddata, Tesseract PDF configuration and notices.
It requires the Debian system libraries and executables declared by `dpkg-deb -f build/stirling-offline.deb Depends`.
It is **not a standalone installer for a bare system**.

1. On a connected, clean matching Debian image with the same baseline packages, use the
   distribution's signed package indexes and `sudo apt-get --download-only install ./build/stirling-offline.deb`.
   Transfer the .deb and the resolved dependencies from /var/cache/apt/archives on trusted media.
   Keep matching licenses and sources if redistributing. Alternatively provision dependencies
   from a matching offline Debian mirror. Verify artifacts against an independently trusted manifest.
2. With the target disconnected, from a directory containing only the selected packages, use
   `sudo apt-get --no-download install ./*.deb`. If dependencies are missing, provision the
   missing packages offline before trying again. The application has no package installer.
3. Run `stirling-offline` as a normal user in a local graphical session. The Debian Chromium
   sandbox must work. Use Add Files, select local files, apply a tool and Download. Chromium
   downloads are copied to ~/Downloads without overwriting existing names. Browser storage and
   recent files may persist in ~/.local/share/stirling-offline. Keep this profile private.
4. Provision additional compatible language data separately, with its license, into
   /usr/lib/stirling-offline/offline/tessdata/ while the application is stopped. The packaged
   worker enumerates that directory. Missing languages produce an error without a download.

No cloud account, Java listener, update service, DNS configuration or API key is required.
Use local, trusted input files. Run this experimental edition in a dedicated offline environment.
The Chromium window can show browser controls and an automation banner. This package uses a
virtual origin handled in-process, with no HTTPS service listening on the machine.

## Validation from frontend/

```sh
node --test offline/transport.test.mjs
node_modules/.bin/tsc -p offline
node_modules/.bin/tsc --noEmit -p src/editor/core/tsconfig.json
node_modules/.bin/vitest run --maxWorkers=3 \
  src/editor/core/hooks/tools/{merge,rotate,split,compress,ocr,redact,convert,removePages,addPassword,addWatermark,crop} \
  src/editor/core/components/tools/{addPassword,merge,ocr,crop} \
  src/editor/core/services/failureReporting.test.ts src/editor/core/hooks/useEndpointConfig
bash offline/verify.sh
```

The last command extracts the package to a new directory, adds test drivers and sample files,
limits PATH to system binaries, traces nine worker tests and exercises two launches. Set
IDLE_MS to increase the initial 60-second idle check. Review all traces in the printed directory,
especially denied socket calls. The test driver uses headless Chromium with the Chromium sandbox
off in this container. The seccomp boundary remains active. The .deb does not include that driver.
Only use fixtures for this test. Logs may contain document fragments. Keep traces private.

## Separate native Tauri target • unverified

After building the offline assets, use a Linux Rust/Cargo host with Tauri 2 prerequisites,
libwebkit2gtk-4.1-dev, libgtk-3-dev, libseccomp-dev and the Python/native PDF packages above.

```sh
cd src-tauri/offline
../../node_modules/.bin/tauri build --bundles deb
```

This separate crate is an experimental native host using the same core and worker. Cargo must
first resolve its dependencies. It has no verified lockfile or tested installer. The native
worker expects system Tesseract data. Navigation, rendering, file dialogs, saving and shutdown
must be validated before use. Neither Windows nor macOS is supported by this Linux syscall policy.

## Windows x64 installer (experimental)

For the partial Windows edition, start with the same locked frontend dependencies
and Node 24. Run these commands from `frontend` with Python 3.10 or later.

```sh
python3 offline/windows/package.py
node --test offline/transport.test.mjs offline/windows/operations.test.mjs
node_modules/.bin/tsc -p offline
```

The build checks the Windows-specific Vite graph and forbidden hosts and verifies
both ZIP archives against the source assets. Copy
`build/StirlingOffline-3.6.1-Windows-x64.zip` to a disconnected Windows 10/11
x64 machine. Extract all files to a writable local directory. Run `Install.cmd`.
It uses the installed .NET Framework 4.8 C# compiler, embeds the editor and
uninstaller into an unsigned `StirlingOfflineSetup.exe`, checks the embedded
archive, and offers a per-user installation. To build just the executable on a
Windows build host, run `Install.cmd --build-only`. Keep the license notices
with the executable. No runtime package manager is used.

Microsoft Edge and Windows Script Host for the Start menu shortcut must already
be installed. Start **Stirling Offline** from Start. Save your work before
closing the private window. Close the app and run
`%LOCALAPPDATA%\StirlingOffline\Uninstall.cmd` to remove it and the dedicated
browser profile. Save downloads outside the installation directory.

The installer and browser isolation have not been tested on Windows. Use a
disconnected machine. See `frontend/offline/windows/README.txt` for the limited
tool set and `OFFLINE_VERIFICATION.md` for the Linux-hosted browser tests.

"""Build and verify the Windows installer archive from locally installed dependencies."""
from io import BytesIO
import os
from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED

HERE = Path(__file__).resolve().parent
FRONTEND = HERE.parents[1]
DIST = FRONTEND / "dist-windows-offline"
OUTPUT = FRONTEND / "build/StirlingOffline-3.6.1-Windows-x64.zip"


def package():
    env = dict(os.environ, STIRLING_OFFLINE_TARGET="windows",
               NODE_OPTIONS="--max-old-space-size=10000")
    subprocess.run(["node", "node_modules/vite/bin/vite.js", "build", "--mode", "offline",
                    "--outDir", DIST.name], cwd=FRONTEND, env=env, check=True)
    subprocess.run([sys.executable, "offline/check_bundle.py", DIST.name],
                   cwd=FRONTEND, check=True)
    files = {file.relative_to(DIST).as_posix(): file for file in sorted(DIST.rglob("*"))
             if file.is_file()}
    files["LICENSE.txt"] = FRONTEND.parent / "LICENSE"
    files["3rdPartyLicenses.json"] = FRONTEND / "src/assets/3rdPartyLicenses.json"
    site = BytesIO()
    with ZipFile(site, "w", ZIP_DEFLATED) as payload:
        for name, file in files.items():
            payload.write(file, name)
    OUTPUT.parent.mkdir(exist_ok=True)
    with ZipFile(OUTPUT, "w", ZIP_DEFLATED) as setup:
        setup.writestr("Site.zip", site.getvalue(), ZIP_STORED)
        for name in ("Install.cmd", "Uninstall.cmd", "Launcher.cs", "README.txt"):
            setup.writestr(name, (HERE / name).read_text(encoding="utf-8").replace("\n", "\r\n"))
        setup.write(FRONTEND / "src-tauri/icons/windows/app.ico", "app.ico")
        for name in ("LICENSE.txt", "3rdPartyLicenses.json"):
            setup.write(files[name], name)
    with ZipFile(OUTPUT) as setup, ZipFile(BytesIO(setup.read("Site.zip"))) as payload:
        if setup.testzip() or payload.testzip() or set(payload.namelist()) != set(files):
            raise ValueError("Installer integrity check failed")
        for name, file in files.items():
            if file.read_bytes() != payload.read(name):
                raise ValueError("Asset mismatch: " + name)
    print(f"Verified {len(files)} embedded files in {OUTPUT}")


if __name__ == "__main__":
    package()

## Stirling Offline 3.6.1 • First prerelease

Use this experimental edition on a disconnected computer and keep your original documents. Both builds provide local viewing, merging, page selection, splitting, rotation, rearrangement and text watermarks.

### Choose a package

- **Windows 10/11 x64** — Extract `StirlingOffline-3.6.1-Windows-x64.zip` into a writable folder and run `Install.cmd`. You need Microsoft Edge, .NET Framework 4.8 with the C# compiler and Windows Script Host installed locally. The script compiles the unsigned installer and adds a Start menu shortcut. The [Windows build](https://github.com/smxhq/Stirling-PDF/blob/v3.6.1-offline.1/frontend/offline/windows/README.txt) omits OCR, compression, password operations, flattening, repair and embedded image extraction.
- **Debian 13 amd64** — Follow the [offline dependency and installation guide](https://github.com/smxhq/Stirling-PDF/blob/v3.6.1-offline.1/OFFLINE_BUILD.md) before installing `stirling-offline.deb`. This version uses a local PDF worker and includes English OCR data.

### Verification and limitations

Use `Get-FileHash` in PowerShell or `sha256sum` on Linux and compare your package with `SHA256SUMS.txt`. The optional `stirling-offline.bundle` backs up the implementation through commit `af4a0ca0d` and requires base commit `ab29409f369e4fadf6c7642a43a44934c7997195`. GitHub's source archives also include the release documentation.

The Windows editor was tested in Chromium on Linux. **Windows installation and Edge network behavior are untested.** Linux tests recorded blocked socket calls. Zero external connection attempts remain unverified on both platforms.

[Verification report](https://github.com/smxhq/Stirling-PDF/blob/v3.6.1-offline.1/OFFLINE_VERIFICATION.md) · [Network audit](https://github.com/smxhq/Stirling-PDF/blob/v3.6.1-offline.1/OFFLINE_AUDIT.md) · [Changes](https://github.com/smxhq/Stirling-PDF/blob/v3.6.1-offline.1/OFFLINE_CHANGES.md)

Stirling Offline 3.6.1 for Windows x64
Experimental build for use on a disconnected computer

Installation
1. Use a Windows 10 or 11 x64 account with Microsoft Edge, .NET Framework
   4.8 including csc.exe, and Windows Script Host available locally.
2. Extract the entire ZIP to a writable local folder. Open Install.cmd.
   It builds StirlingOfflineSetup.exe with the Windows compiler, checks
   the embedded files and offers a per-user installation. No administrator
   privileges, downloads, online account or separate PDF server are needed.
3. Open Stirling Offline from Start. Save downloads before closing the
   window. The private browser session is temporary. If your organization
   blocks scripts or unsigned executables, consult your administrator.
4. To uninstall, close the app and run
   %LOCALAPPDATA%\StirlingOffline\Uninstall.cmd
   The uninstaller removes the shortcut, executable and dedicated browser
   profile. Keep downloaded PDFs outside the application folder.

Scope
The editor runs local PDF operations in an Edge window. A read-only
launcher serves embedded assets at 127.0.0.1 on a temporary port. Documents
are processed in the editor. Large documents can exhaust available memory.
Tested on Linux Chromium only. Setup and Edge behavior are unverified on
Windows. The browser and operating system can attempt background network
access. No guarantee of zero connection attempts. Use trusted documents.

Supports merge, page selection and reordering, rotation, removal, manual
crop, split by pages or count, text watermarks in standard Latin fonts,
PNG/JPEG to PDF, plain text extraction and individual color page images.
The editor also has client-side viewing and annotation controls. Rewriting
a PDF may invalidate signatures or lose document-level metadata and forms.
Keep originals. This build lacks OCR, compression, password tools, repair,
flattening, embedded image extraction and the Linux Python worker.

@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "CSC=%SystemRoot%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" (
  echo Windows x64 with .NET Framework 4.8 is required.
  goto failed
)
echo Preparing Stirling Offline Setup using the Windows .NET Framework...
"%CSC%" /nologo /noconfig /target:winexe /platform:x64 /optimize+ /out:StirlingOfflineSetup.exe /win32icon:app.ico /reference:System.dll,System.Core.dll,System.IO.Compression.dll,System.Windows.Forms.dll,Microsoft.CSharp.dll /resource:Site.zip,Site.zip /resource:Uninstall.cmd,Uninstall.cmd Launcher.cs
if errorlevel 1 goto failed
start /wait "" "%~dp0StirlingOfflineSetup.exe" --check
if errorlevel 1 goto failed
if /i "%~1"=="--build-only" exit /b 0
start /wait "" "%~dp0StirlingOfflineSetup.exe" --install
if errorlevel 1 goto failed
exit /b 0
:failed
echo Setup did not complete. Extract the entire ZIP to a local writable folder before running Install.cmd.
pause
exit /b 1

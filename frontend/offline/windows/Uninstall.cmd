@echo off
setlocal
set "DIR=%LOCALAPPDATA%\StirlingOffline"
if /i not "%~dp0"=="%DIR%\" exit /b 1
echo Close Stirling Offline before uninstalling.
"%SystemRoot%\System32\choice.exe" /M "Remove Stirling Offline and its private browser profile"
if not "%errorlevel%"=="1" exit /b 0
"%DIR%\StirlingOffline.exe" --remove-shortcut
if errorlevel 1 exit /b 1
del /q "%DIR%\StirlingOffline.exe"
if exist "%DIR%\StirlingOffline.exe" goto busy
if exist "%DIR%\Profile" rmdir /s /q "%DIR%\Profile"
if exist "%DIR%\Profile" goto busy
cd /d "%LOCALAPPDATA%"
(del /q "%~f0" & rmdir "%DIR%" & exit /b 0)
:busy
echo Close Stirling Offline and retry.
pause
exit /b 1

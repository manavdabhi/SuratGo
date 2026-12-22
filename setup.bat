@echo off
title SuratGo setup
if not exist "%~dp0setup.ps1" goto :notextracted
if not exist "%~dp0API\API.csproj" goto :notextracted
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1"
set code=%errorlevel%
echo.
if not defined SURATGO_NOPAUSE pause
exit /b %code%

:notextracted
echo.
echo  The other SuratGo files are missing next to this one.
echo  If you opened this from inside a ZIP: right-click the ZIP, choose "Extract All",
echo  then double-click setup.bat in the extracted folder.
echo.
if not defined SURATGO_NOPAUSE pause
exit /b 1

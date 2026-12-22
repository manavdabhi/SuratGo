@echo off
setlocal
title SuratGo
pushd "%~dp0"

echo.
echo  ==========================================
echo    SuratGo - Surat City Bus and BRTS Guide
echo  ==========================================
echo.

rem --- Already running (Visual Studio or an earlier run)? Just open the site.
call :answers https://localhost:7101/api/map/data
if not errorlevel 1 (
    call :answers https://localhost:7201/
    if not errorlevel 1 (
        echo  SuratGo is already running. Opening it...
        start "" https://localhost:7201
        goto :end
    )
)

rem --- Checks
where dotnet >nul 2>nul
if errorlevel 1 (
    echo  [X] .NET SDK not found. Install .NET 8 SDK or newer:
    echo      https://dotnet.microsoft.com/download
    goto :fail
)

dotnet user-secrets list --project API 2>nul | findstr /b /c:"ConnectionStrings:DBConnectionString" >nul
if errorlevel 1 (
    echo  [X] The database connection is not set up on this computer.
    echo      Follow "First-time setup" in README.md, steps 1 and 2.
    goto :fail
)

dotnet dev-certs https --check --trust >nul 2>nul
if errorlevel 1 (
    echo  [!] The local HTTPS certificate is not trusted yet.
    echo      Windows will ask once: choose Yes.
    dotnet dev-certs https --trust
)

rem --- Build once, so the two programs do not build over each other
echo  [1/3] Building...
dotnet build SuratGo.sln --nologo --verbosity quiet -clp:ErrorsOnly
if errorlevel 1 (
    echo.
    echo  [X] Build failed. If SuratGo is open and running in Visual Studio, stop it with Shift+F5 and try again.
    goto :fail
)

echo  [2/3] Starting the API and the website...
start "SuratGo API" /min /D "%~dp0API" cmd /k dotnet run --no-build --launch-profile https
start "SuratGo Web" /min /D "%~dp0Web" cmd /k dotnet run --no-build --launch-profile https

echo  [3/3] Waiting until they are ready...
set /a tries=0
:wait
set /a tries+=1
if %tries% gtr 60 (
    echo.
    echo  [X] SuratGo did not start in time. Look at the "SuratGo API" and "SuratGo Web" windows
    echo      on the taskbar for the error. Is PostgreSQL running?
    goto :fail
)
ping -n 2 127.0.0.1 >nul
call :answers https://localhost:7101/api/map/data
if errorlevel 1 goto :wait
call :answers https://localhost:7201/
if errorlevel 1 goto :wait

start "" https://localhost:7201
echo.
echo  SuratGo is running:
echo    Website : https://localhost:7201
echo    Admin   : https://localhost:7201/admin
echo    API     : https://localhost:7101/swagger
echo.
echo  To stop it, close the "SuratGo API" and "SuratGo Web" windows on the taskbar.
goto :end

:answers
curl -k -s -f -o nul --max-time 5 %1
exit /b %errorlevel%

:fail
echo.
popd
if not defined SURATGO_NOPAUSE pause
exit /b 1

:end
echo.
popd
if not defined SURATGO_NOPAUSE pause
exit /b 0

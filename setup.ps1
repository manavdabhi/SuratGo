# SuratGo one-click setup for a new Windows computer. Start it with setup.bat.
#   1. installs what is missing: .NET 8 SDK, PostgreSQL 17 (includes pgAdmin 4)
#   2. creates the SuratGo database and loads the routes, stops and fares
#   3. saves the settings in User Secrets (never in the project folder)
#   4. starts SuratGo with run.bat
# Safe to run again: it skips what is done, and never deletes or overwrites an existing database.
#
# Optional, for unattended use: environment variables SURATGO_DB, SURATGO_PG_PASSWORD,
# SURATGO_ADMIN_EMAIL and SURATGO_ADMIN_PASSWORD.

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = $PSScriptRoot
$api = Join-Path $root 'API'
$scripts = Join-Path $root 'Infrastructure\DBScript'
$db = if ($env:SURATGO_DB) { $env:SURATGO_DB } else { 'SuratGo' }
if ($db -notmatch '^[A-Za-z][A-Za-z0-9_]{0,62}$') { Write-Host "Database name '$db' is not valid."; exit 1 }

function Say($text, $color = 'Gray') { Write-Host "  $text" -ForegroundColor $color }
function Step($n, $text) { Write-Host ''; Write-Host " [$n/5] $text" -ForegroundColor Cyan }
function Stop-Setup($text) { Write-Host ''; foreach ($line in $text) { Say $line 'Yellow' }; throw 'SETUP_STOPPED' }

function Read-Secret($prompt) {
    $s = Read-Host "  $prompt" -AsSecureString
    $p = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($p) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p) }
}

function Read-NewPassword($prompt, $pattern, $rule) {
    while ($true) {
        $a = Read-Secret $prompt
        if ($a -cnotmatch $pattern) { Say $rule 'Yellow'; continue }
        if ((Read-Secret 'Type it again') -cne $a) { Say 'The two passwords are not the same. Try again.' 'Yellow'; continue }
        return $a
    }
}

function Update-Path {
    $env:Path = (@([Environment]::GetEnvironmentVariable('Path', 'Machine'), [Environment]::GetEnvironmentVariable('Path', 'User'), $env:Path) | Where-Object { $_ }) -join ';'
}

function Find-Winget {
    $c = Get-Command winget.exe -ErrorAction SilentlyContinue
    if ($c) { return $c.Source }
    $p = Join-Path $env:LOCALAPPDATA 'Microsoft\WindowsApps\winget.exe'
    if (Test-Path $p) { return $p }
}

function Install-Package($id, $name, $url, $extra = @()) {
    $winget = Find-Winget
    if (-not $winget) { Stop-Setup "$name is needed, and this Windows has no 'winget' to install it with.", "Install it from $url", 'then double-click setup.bat again.' }
    Say "Installing $name. This can take several minutes; choose Yes if Windows asks for permission."
    & $winget install --id $id -e --source winget --accept-package-agreements --accept-source-agreements @extra | Out-Host
    return ($LASTEXITCODE -eq 0)
}

function Test-DotNet {
    if (-not (Get-Command dotnet -ErrorAction SilentlyContinue)) { return $false }
    $sdk = @(dotnet --list-sdks) | Where-Object { $_ -match '^(\d+)\.' -and [int]$Matches[1] -ge 8 }
    $run = @(dotnet --list-runtimes) | Where-Object { $_ -match '^Microsoft\.AspNetCore\.App 8\.' }
    return [bool]($sdk -and $run)
}

# The newest PostgreSQL on this computer: folder, port and service
function Find-Postgres {
    $found = @()
    foreach ($k in @(Get-ChildItem 'HKLM:\SOFTWARE\PostgreSQL\Installations' -ErrorAction SilentlyContinue)) {
        $p = Get-ItemProperty $k.PSPath
        $psql = Join-Path $p.'Base Directory' 'bin\psql.exe'
        if (Test-Path $psql) {
            $s = Get-ItemProperty "HKLM:\SOFTWARE\PostgreSQL\Services\$($p.'Service ID')" -ErrorAction SilentlyContinue
            $found += [pscustomobject]@{ Psql = $psql; Major = [int]($p.Version -split '\.')[0]; Port = $(if ($s.Port) { [int]$s.Port } else { 5432 }); Service = $p.'Service ID' }
        }
    }
    $found | Where-Object { $_.Major -ge 13 } | Sort-Object Major -Descending | Select-Object -First 1
}

function Test-PgAdmin {
    $keys = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
    $inPg = Join-Path (Split-Path (Split-Path $pg.Psql)) 'pgAdmin 4\runtime\pgAdmin4.exe'
    return (Test-Path $inPg) -or [bool](Get-ItemProperty $keys -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like 'pgAdmin 4*' })
}

# Runs psql. The password goes through an environment variable, never the command line.
function Invoke-Psql($database, [string[]]$arguments) {
    $env:PGPASSWORD = $script:pgPassword
    $env:PGCLIENTENCODING = 'UTF8'
    $env:PGCONNECT_TIMEOUT = '8'
    $ErrorActionPreference = 'Continue'
    try { & $pg.Psql -h localhost -p $pg.Port -U postgres -d $database -w -X -q -v ON_ERROR_STOP=1 @arguments 2>&1 | ForEach-Object { "$_" } }
    finally { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue }
}
function Get-Value($database, $sql) {
    # Windows PowerShell drops double quotes from program arguments unless they are escaped; without them
    # PostgreSQL would turn "SuratGo" into suratgo
    $r = Invoke-Psql $database @('-A', '-t', '-c', $sql.Replace('"', '\"'))
    if ($LASTEXITCODE -ne 0) { throw "Database error: $($r -join ' ')" }
    return ($r -join "`n").Trim()
}
function Test-Password($password) {
    $script:pgPassword = $password
    $script:pgError = (Invoke-Psql 'postgres' @('-A', '-t', '-c', 'select 1')) -join ' '
    return ($LASTEXITCODE -eq 0)
}

# User Secrets are one JSON file in the Windows profile, outside the project. Keys are kept flat ("JWT:Secret").
function Get-SecretsFile {
    $id = ([xml](Get-Content (Join-Path $api 'API.csproj') -Raw)).Project.PropertyGroup.UserSecretsId | Where-Object { $_ } | Select-Object -First 1
    return Join-Path $env:APPDATA "Microsoft\UserSecrets\$id\secrets.json"
}
function Add-Flat($into, $prefix, $node) {
    foreach ($p in $node.PSObject.Properties) {
        if ($p.Value -is [Management.Automation.PSCustomObject]) { Add-Flat $into "$prefix$($p.Name):" $p.Value } else { $into["$prefix$($p.Name)"] = $p.Value }
    }
}
function Get-Secrets {
    $h = @{}
    $file = Get-SecretsFile
    if (Test-Path $file) {
        $text = [IO.File]::ReadAllText($file)
        if ($text.Trim()) {
            try { Add-Flat $h '' ($text | ConvertFrom-Json) } catch { throw "The settings file is damaged: $file. Fix or rename it, then run setup.bat again." }
        }
    }
    return $h
}
function Save-Secrets($values, [string[]]$remove = @()) {
    $h = Get-Secrets
    foreach ($k in $remove) { $h.Remove($k) }
    foreach ($k in $values.Keys) { $h[$k] = $values[$k] }
    $file = Get-SecretsFile
    [void](New-Item -ItemType Directory (Split-Path $file) -Force)
    [IO.File]::WriteAllText($file, ($h | ConvertTo-Json), (New-Object Text.UTF8Encoding $false))
}

$created = $false
$pgPassword = $null
try {
    Write-Host ''
    Write-Host '  SuratGo setup' -ForegroundColor White
    Say 'Installs what is missing, creates the database and starts SuratGo.'

    # ---------- 1. .NET ----------
    Step 1 '.NET 8'
    Update-Path
    if (-not (Test-DotNet)) {
        [void](Install-Package 'Microsoft.DotNet.SDK.8' '.NET 8 SDK' 'https://dotnet.microsoft.com/download/dotnet/8.0')
        Update-Path
        if (-not (Test-DotNet)) { Stop-Setup '.NET 8 could not be installed.', 'Install the SDK from https://dotnet.microsoft.com/download/dotnet/8.0', 'then double-click setup.bat again.' }
    }
    Say '.NET is ready.' 'Green'

    # ---------- 2. PostgreSQL ----------
    Step 2 'PostgreSQL and pgAdmin'
    $url = 'https://www.postgresql.org/download/windows/'
    $pg = Find-Postgres
    $newPassword = $null
    if (-not $pg) {
        Say 'PostgreSQL is not installed. Choose a password for its main user (postgres).'
        Say 'Keep it: you also need it to open the database in pgAdmin.' 'White'
        $pattern = '^[A-Za-z0-9_@.\-]{8,}$'
        $newPassword = if ($env:SURATGO_PG_PASSWORD -match $pattern) { $env:SURATGO_PG_PASSWORD } else {
            Read-NewPassword 'New PostgreSQL password' $pattern 'Use at least 8 letters or digits. Allowed symbols: _ @ . -' }

        # The installer reads the password from a file only this user and Windows can open; it is deleted right after
        $dir = Join-Path $env:ProgramData ('SuratGoSetup' + [guid]::NewGuid().ToString('N').Substring(0, 8))
        [void](New-Item -ItemType Directory $dir)
        try {
            $me = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
            & "$env:SystemRoot\System32\icacls.exe" $dir /inheritance:r /grant:r "*${me}:(OI)(CI)F" '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-18:(OI)(CI)F' | Out-Null
            if ($LASTEXITCODE -ne 0) { throw 'The temporary folder could not be protected.' }
            [IO.File]::WriteAllText("$dir\pg.txt", "mode=unattended`r`nunattendedmodeui=minimal`r`nsuperpassword=$newPassword`r`nserverport=5432`r`n")
            $ok = Install-Package 'PostgreSQL.PostgreSQL.17' 'PostgreSQL 17 with pgAdmin 4' $url @('--override', "--optionfile $dir\pg.txt")
        } finally { Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue }

        $pg = Find-Postgres
        if (-not $pg) {
            Say 'The automatic install did not finish. Opening the normal PostgreSQL installer instead:' 'Yellow'
            Say 'keep every suggested choice, and type a password you will remember.' 'Yellow'
            [void](Install-Package 'PostgreSQL.PostgreSQL.17' 'PostgreSQL 17' $url @('--interactive'))
            $newPassword = $null
            $pg = Find-Postgres
        }
        if (-not $pg) { Stop-Setup 'PostgreSQL could not be installed.', "Install it from $url (keep port 5432)", 'then double-click setup.bat again.' }
    }

    $service = Get-Service $pg.Service -ErrorAction SilentlyContinue
    if ($service -and $service.Status -ne 'Running') {
        Say 'Starting PostgreSQL. Choose Yes if Windows asks for permission.'
        try { Start-Process "$env:SystemRoot\System32\sc.exe" -ArgumentList "start $($pg.Service)" -Verb RunAs -WindowStyle Hidden -Wait } catch { }
        try { $service.WaitForStatus('Running', '00:00:30') } catch { Stop-Setup 'PostgreSQL is installed but not running.', "Start the service '$($pg.Service)' in Windows Services, then run setup.bat again." }
    }

    # Find a password that works: just chosen, already saved, given, or typed
    $secrets = Get-Secrets
    $saved = $null
    if ($secrets['ConnectionStrings:DBConnectionString']) {
        try {
            $cs = New-Object System.Data.Common.DbConnectionStringBuilder
            $cs.set_ConnectionString($secrets['ConnectionStrings:DBConnectionString'])
            if ("$($cs['Host'])" -in 'localhost', '127.0.0.1' -and "$($cs['Username'])" -eq 'postgres') { $saved = "$($cs['Password'])" }
        } catch { }
    }
    $works = $false
    foreach ($p in @($newPassword, $env:SURATGO_PG_PASSWORD, $saved)) { if ($p -and (Test-Password $p)) { $works = $true; break } }
    if (-not $works) { Say "Type the password of PostgreSQL's main user (postgres), chosen when PostgreSQL was installed." }
    for ($i = 1; -not $works -and $i -le 5; $i++) {
        $works = Test-Password (Read-Secret 'PostgreSQL password')
        if (-not $works) { Say $(if ($pgError -match 'password|authentication') { 'That password is not right.' } else { $pgError }) 'Yellow' }
    }
    if (-not $works) { Stop-Setup 'Could not sign in to PostgreSQL.', 'If you forgot the password, reset it or reinstall PostgreSQL, then run setup.bat again.' }
    Say "PostgreSQL $($pg.Major) is ready." 'Green'

    if (Test-PgAdmin) { Say 'pgAdmin is ready.' 'Green' }
    elseif (Install-Package 'PostgreSQL.pgAdmin' 'pgAdmin 4' 'https://www.pgadmin.org/download/pgadmin-4-windows/') { Say 'pgAdmin is ready.' 'Green' }
    else { Say 'pgAdmin was not installed. SuratGo works without it; get it later from https://www.pgadmin.org' 'Yellow' }

    # ---------- 3. Database ----------
    Step 3 "Database '$db'"
    $exists = (Get-Value 'postgres' "select count(*) from pg_database where datname = '$db'") -eq '1'
    $tables = if ($exists) { [int](Get-Value $db "select count(*) from information_schema.tables where table_schema = 'public'") } else { 0 }
    if ($tables -gt 0) {
        if ((Get-Value $db "select to_regclass('public.route_stop') is not null and to_regclass('public.aspnet_users') is not null") -ne 't') {
            Stop-Setup "A database named '$db' already exists but it is not a complete SuratGo database.", 'Nothing was changed. Rename or remove it in pgAdmin, then run setup.bat again.'
        }
        Say 'It already exists, so it is kept as it is.' 'Green'
    } else {
        if (-not $exists) {
            [void](Get-Value 'postgres' "create database ""$db"" encoding 'UTF8' template template0")
            $created = $true
        }
        # Same order as README.md: tables, seed, columns the functions need, functions, then the official data.
        # 02 to 04 are not for new databases. New numbered scripts are picked up by themselves.
        $first = 'fn_minutes_to_hhmm.sql', 'journey_leg.sql'
        $functions = Get-ChildItem $scripts -Filter *.sql | Where-Object { $_.Name -notmatch '^\d' -and $_.Name -notin $first } | Sort-Object Name | ForEach-Object { $_.Name }
        $data = Get-ChildItem $scripts -Filter *.sql | Where-Object { $_.Name -match '^(\d\d)_' -and [int]$Matches[1] -ge 5 } | Sort-Object Name | ForEach-Object { $_.Name }
        $order = @('00_create_tables.sql', '01_seed.sql') + $first + $functions + $data
        Say "Loading $($order.Count) scripts..."
        foreach ($f in $order) {
            $out = Invoke-Psql $db @('-f', (Join-Path $scripts $f))
            if ($LASTEXITCODE -ne 0) { throw "$f failed: $(($out | Select-Object -Last 5) -join ' ')" }
        }
        $created = $false
        Say "Loaded $(Get-Value $db 'select count(*) from route') routes and $(Get-Value $db 'select count(*) from stop') stops." 'Green'
    }

    # ---------- 4. Settings ----------
    Step 4 'Settings and admin account'
    $conn = New-Object System.Data.Common.DbConnectionStringBuilder
    $conn['Host'] = 'localhost'; $conn['Port'] = "$($pg.Port)"; $conn['Database'] = $db; $conn['Username'] = 'postgres'; $conn['Password'] = $pgPassword
    $set = @{ 'ConnectionStrings:DBConnectionString' = $conn.ConnectionString }
    if ("$($secrets['JWT:Secret'])".Length -lt 32) {
        $bytes = New-Object byte[] 48
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create(); $rng.GetBytes($bytes); $rng.Dispose()
        $set['JWT:Secret'] = [Convert]::ToBase64String($bytes)
    }
    $adminSql = "select count(*) from aspnet_user_roles ur join aspnet_roles r on r.id = ur.role_id where r.name = 'Admin'"
    $newAdmin = (Get-Value $db $adminSql) -eq '0'
    $email = $null
    if ($newAdmin) {
        Say 'Create your SuratGo admin login (for the admin panel):'
        $email = "$env:SURATGO_ADMIN_EMAIL"
        while ($email -notmatch '^[^@\s]+@[^@\s]+\.[^@\s]+$') { $email = (Read-Host '  Admin email').Trim() }
        $pattern = '^(?=.*[a-z])(?=.*\d).{6,}$'
        $adminPassword = if ($env:SURATGO_ADMIN_PASSWORD -cmatch $pattern) { $env:SURATGO_ADMIN_PASSWORD } else {
            Read-NewPassword 'Admin password' $pattern 'Use at least 6 characters, with a small letter and a digit.' }
        $set['SeedAdmin:Name'] = 'SuratGo Admin'; $set['SeedAdmin:Email'] = $email; $set['SeedAdmin:Password'] = $adminPassword
    }
    Save-Secrets $set
    Say 'Saved on this computer only (User Secrets), not in the project folder.' 'Green'

    # ---------- 5. Start ----------
    Step 5 'Starting SuratGo'
    $pause = $env:SURATGO_NOPAUSE
    $env:SURATGO_NOPAUSE = '1'
    # No pipe here: it would stay open, and setup would wait, until the API and Web windows are closed
    & "$env:SystemRoot\System32\cmd.exe" /c "`"$root\run.bat`""
    $started = $LASTEXITCODE -eq 0
    $env:SURATGO_NOPAUSE = $pause
    if (-not $started) { Stop-Setup 'Setup is done, but SuratGo did not start. See the message above, then double-click run.bat.' }

    if ($newAdmin) {
        if ((Get-Value $db $adminSql) -eq '0') { Stop-Setup 'SuratGo runs, but the admin account was not created.', 'Look at the "SuratGo API" window for the reason, then run setup.bat again.' }
        # The account exists now, so its password does not need to stay in the settings
        Save-Secrets @{} @('SeedAdmin:Password', 'SeedAdmin:Email', 'SeedAdmin:Name')
    }
    Write-Host '  Setup finished.' -ForegroundColor Green
    if ($email) { Say "Admin login: $email, with the password you chose." }
    Say 'From now on, just double-click run.bat to start SuratGo.'
    exit 0
}
catch {
    if ("$_" -ne 'SETUP_STOPPED') { Write-Host ''; Say "Setup stopped: $_" 'Red' }
    if ($created) {
        # Only the half-made database from this very run
        try { [void](Get-Value 'postgres' "drop database ""$db"""); Say "The unfinished database '$db' was removed, so you can simply run setup.bat again." } catch { }
    }
    exit 1
}

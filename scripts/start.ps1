# Single-command bootstrap and launcher for HATSOFF on Windows.
# - If Docker is missing: installs Rancher Desktop (free/open-source, moby/dockerd engine) via winget and starts it.
# - Creates .env from .env.example if missing.
# - Downloads missing media assets into server\public\media natively (no Git Bash required).
# - Builds and starts PostgreSQL (auto-seeded), the React+Express app, and Caddy reverse proxy.
#
# Usage: powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1 [-FetchMedia]
[CmdletBinding()]
param(
    [switch]$FetchMedia
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

function Write-Log([string]$Message) {
    Write-Host "[hatsoff] $Message"
}

function Write-Warn([string]$Message) {
    Write-Warning "[hatsoff] $Message"
}

function Refresh-ProcessPath {
    $machinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
    $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
    $extraDirs = @(
        "$env:LOCALAPPDATA\Programs\Rancher Desktop\resources\resources\win32\bin",
        "$env:ProgramFiles\Rancher Desktop\resources\resources\win32\bin",
        "$env:ProgramFiles\Docker\Docker\resources\bin"
    ) | Where-Object { $_ -and (Test-Path $_) }

    $parts = @($machinePath, $userPath) + $extraDirs | Where-Object { $_ }
    $env:Path = ($parts -join ";")
}

function Test-DockerReady {
    $dockerCmd = Get-Command docker -ErrorAction SilentlyContinue
    if (-not $dockerCmd) { return $false }
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $null = & docker info 2>&1
        return ($LASTEXITCODE -eq 0)
    } catch {
        return $false
    } finally {
        $ErrorActionPreference = $prevPref
    }
}

function Wait-ForDocker([int]$MaxAttempts = 60, [int]$DelaySeconds = 3) {
    for ($i = 1; $i -le $MaxAttempts; $i++) {
        Refresh-ProcessPath
        if (Test-DockerReady) {
            return $true
        }
        Start-Sleep -Seconds $DelaySeconds
    }
    return $false
}

function Find-RancherCtl {
    Refresh-ProcessPath
    $cmd = Get-Command rdctl -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    foreach ($candidate in @(
        "$env:LOCALAPPDATA\Programs\Rancher Desktop\resources\resources\win32\bin\rdctl.exe",
        "$env:ProgramFiles\Rancher Desktop\resources\resources\win32\bin\rdctl.exe"
    )) {
        if (Test-Path $candidate) { return $candidate }
    }
    return $null
}

function Find-RancherExe {
    foreach ($candidate in @(
        "$env:LOCALAPPDATA\Programs\Rancher Desktop\Rancher Desktop.exe",
        "$env:ProgramFiles\Rancher Desktop\Rancher Desktop.exe"
    )) {
        if (Test-Path $candidate) { return $candidate }
    }
    return $null
}

function Ensure-Docker {
    Refresh-ProcessPath
    if (Test-DockerReady) {
        Write-Log "Docker daemon is already running."
    } else {
        $rdctl = Find-RancherCtl
        $dockerDesktopExe = "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe"

        if ($rdctl) {
            Write-Log "Docker daemon is not running; starting Rancher Desktop (moby engine)..."
            try {
                & $rdctl start --container-engine.name=moby 2>$null
            } catch {
                $rdExe = Find-RancherExe
                if ($rdExe) { Start-Process -FilePath $rdExe }
            }
            if (-not (Wait-ForDocker -MaxAttempts 60 -DelaySeconds 3)) {
                throw "Rancher Desktop did not become ready in time. If WSL 2 was just enabled, reboot Windows and re-run this script."
            }
        } elseif (Test-Path $dockerDesktopExe) {
            Write-Log "Docker Desktop is installed but not running; starting Docker Desktop..."
            Start-Process -FilePath $dockerDesktopExe
            if (-not (Wait-ForDocker -MaxAttempts 60 -DelaySeconds 3)) {
                throw "Docker Desktop did not become ready in time. Please check Docker Desktop and re-run."
            }
        } else {
            Write-Log "Docker runtime not found. Installing Rancher Desktop via winget..."
            $winget = Get-Command winget -ErrorAction SilentlyContinue
            if (-not $winget) {
                throw "winget is not available. Install App Installer from the Microsoft Store or install Rancher Desktop manually from https://rancherdesktop.io/ and re-run."
            }

            & winget install -e --id suse.RancherDesktop --accept-source-agreements --accept-package-agreements
            if ($LASTEXITCODE -ne 0) {
                throw "winget failed to install Rancher Desktop (exit code $LASTEXITCODE)."
            }

            Refresh-ProcessPath
            $rdctl = Find-RancherCtl
            Write-Log "Starting Rancher Desktop with Docker (moby) engine (first startup may take 1-2 minutes)..."
            if ($rdctl) {
                try {
                    & $rdctl start --container-engine.name=moby 2>$null
                } catch {
                    $rdExe = Find-RancherExe
                    if ($rdExe) { Start-Process -FilePath $rdExe }
                }
            } else {
                $rdExe = Find-RancherExe
                if ($rdExe) { Start-Process -FilePath $rdExe }
            }

            if (-not (Wait-ForDocker -MaxAttempts 60 -DelaySeconds 3)) {
                throw "Rancher Desktop was installed, but Docker is not ready yet. If Windows enabled WSL 2 for the first time, please reboot and re-run .\scripts\start.ps1."
            }
        }
    }

    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $null = & docker compose version 2>&1
        $composeExit = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $prevPref
    }
    if ($composeExit -ne 0) {
        throw "'docker compose' is not available. Ensure Docker Compose v2 is installed and on PATH."
    }
}

function Read-EnvValue([string]$Key, [string]$DefaultValue = "") {
    if (-not (Test-Path ".env")) { return $DefaultValue }
    $match = Get-Content ".env" | Where-Object { $_ -match "^${Key}=" } | Select-Object -Last 1
    if (-not $match) { return $DefaultValue }
    $val = ($match -split "=", 2)[1].Trim().Trim('"').Trim("'")
    if ([string]::IsNullOrWhiteSpace($val)) { return $DefaultValue }
    return $val
}

function New-JwtSecret {
    $bytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $rng.GetBytes($bytes)
    } finally {
        $rng.Dispose()
    }
    return ([System.BitConverter]::ToString($bytes) -replace '-', '').ToLowerInvariant()
}

function Ensure-Env {
    if (-not (Test-Path ".env")) {
        Write-Log "Creating .env from .env.example..."
        Copy-Item ".env.example" ".env"
    }

    $jwtSecret = Read-EnvValue "JWT_SECRET" ""
    if ([string]::IsNullOrWhiteSpace($jwtSecret)) {
        Write-Log "Generating JWT_SECRET in .env for the Admin Portal and Chat Assistant..."
        $jwtSecret = New-JwtSecret
        $content = Get-Content ".env" -Raw
        if ($content -match '(?m)^JWT_SECRET=.*$') {
            $content = [regex]::Replace($content, '(?m)^JWT_SECRET=.*$', "JWT_SECRET=$jwtSecret")
        } else {
            $content = $content.TrimEnd() + "`nJWT_SECRET=$jwtSecret`n"
        }
        Set-Content -Path ".env" -Value $content -NoNewline
    }
}

function Ensure-Media {
    $destRoot = Join-Path $RepoRoot "server\public\media"
    if (-not (Test-Path $destRoot)) {
        New-Item -ItemType Directory -Path $destRoot -Force | Out-Null
    }

    $needsFetch = $FetchMedia.IsPresent
    $sentinelFiles = @(
        (Join-Path $destRoot "images\logo.jpg"),
        (Join-Path $destRoot "pdf\brochure_hatsoff.pdf"),
        (Join-Path $destRoot "video\tv-documentary.gif")
    )
    foreach ($file in $sentinelFiles) {
        if (-not (Test-Path $file) -or ((Get-Item $file).Length -eq 0)) {
            $needsFetch = $true
            break
        }
    }

    if (-not $needsFetch) {
        Write-Log "Media assets already present in server\public\media."
        return
    }

    $manifestScript = Join-Path $RepoRoot "scripts\fetch-media.sh"
    if (-not (Test-Path $manifestScript)) {
        Write-Warn "scripts\fetch-media.sh not found; skipping media download."
        return
    }

    Write-Log "Downloading missing media assets into server\public\media..."
    $baseUrl = "https://www.hatsoff-training.com"
    $lines = Get-Content $manifestScript
    $ok = 0
    $fail = 0

    foreach ($line in $lines) {
        if ($line -match '^\s*"((?:images|pdf|video)/[^"]+)"\s*$') {
            $relPath = $Matches[1]
            $outPath = Join-Path $destRoot ($relPath -replace '/', '\')
            if ((Test-Path $outPath) -and ((Get-Item $outPath).Length -gt 0)) {
                $ok++
                continue
            }

            $parentDir = Split-Path -Parent $outPath
            if (-not (Test-Path $parentDir)) {
                New-Item -ItemType Directory -Path $parentDir -Force | Out-Null
            }

            $encodedPath = ($relPath -split '/' | ForEach-Object { [System.Uri]::EscapeDataString($_) }) -join '/'
            $url = "$baseUrl/$encodedPath"
            try {
                Invoke-WebRequest -Uri $url -OutFile $outPath -UseBasicParsing -TimeoutSec 30
                $ok++
            } catch {
                $fail++
                if (Test-Path $outPath) { Remove-Item $outPath -Force -ErrorAction SilentlyContinue }
                Write-Warn "Failed to download $relPath"
            }
        }
    }

    Write-Log "Media check complete (present/downloaded: $ok, failed: $fail)."
}

function Wait-ForApp([string]$HttpPort, [string]$SiteDomain) {
    $url = "http://127.0.0.1:$HttpPort/api/health"
    Write-Log "Waiting for application health check through Caddy ($url)..."
    $isCustomDomain = (-not [string]::IsNullOrWhiteSpace($SiteDomain)) -and (-not $SiteDomain.StartsWith(":"))

    for ($i = 1; $i -le 45; $i++) {
        try {
            if ($isCustomDomain) {
                $null = & docker compose exec -T app wget -qO- http://127.0.0.1:4000/api/health 2>$null
                if ($LASTEXITCODE -eq 0) { return $true }
            } else {
                $resp = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 5
                if ($resp.StatusCode -eq 200) { return $true }
            }
        } catch {
            # Still starting up
        }
        Start-Sleep -Seconds 2
    }
    return $false
}

Ensure-Docker
Ensure-Env
Ensure-Media

Write-Log "Building and starting PostgreSQL, HATSOFF app (React + Express), and Caddy..."
$prevPref = $ErrorActionPreference
$ErrorActionPreference = "Continue"
try {
    & docker compose up -d --build
    $upExit = $LASTEXITCODE
} finally {
    $ErrorActionPreference = $prevPref
}
if ($upExit -ne 0) {
    throw "docker compose up failed (exit code $upExit)."
}

$httpPort = Read-EnvValue "HTTP_PORT" "80"
$siteDomain = Read-EnvValue "SITE_DOMAIN" ""

if (Wait-ForApp -HttpPort $httpPort -SiteDomain $siteDomain) {
    Write-Log "HATSOFF stack is healthy and running!"
} else {
    Write-Warn "Health check timed out. Check logs with: docker compose logs -f"
}

if ((-not [string]::IsNullOrWhiteSpace($siteDomain)) -and (-not $siteDomain.StartsWith(":"))) {
    $baseUrl = "https://$siteDomain"
} elseif ($httpPort -eq "80") {
    $baseUrl = "http://localhost"
} else {
    $baseUrl = "http://localhost:$httpPort"
}
Write-Log "Site URL:  $baseUrl"
Write-Log "Admin UI:  $baseUrl/admin"
Write-Log "API Docs:  $baseUrl/api/docs"
Write-Log "Health:    $baseUrl/api/health"
Write-Log "Logs:      docker compose logs -f"
Write-Log "Stop:      docker compose down"

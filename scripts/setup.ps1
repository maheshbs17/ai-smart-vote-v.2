[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Invoke-CheckedCommand {
    param(
        [Parameter(Mandatory = $true)]
        [string]$FilePath,
        [Parameter(Mandatory = $true)]
        [string[]]$ArgumentList
    )

    & $FilePath @ArgumentList
    if ($LASTEXITCODE -ne 0) {
        throw "Command failed with exit code $LASTEXITCODE`: $FilePath $($ArgumentList -join ' ')"
    }
}

$nodeCommand = Get-Command node -ErrorAction Stop
$nodeVersionText = (& $nodeCommand.Source --version).TrimStart("v")
$nodeVersion = [version]$nodeVersionText
$supportedNode = ($nodeVersion.Major -eq 20 -and $nodeVersion -ge [version]"20.19.0") -or
    ($nodeVersion.Major -ge 22 -and ($nodeVersion.Major -gt 22 -or $nodeVersion -ge [version]"22.12.0"))
if (-not $supportedNode) {
    throw "Node.js $nodeVersionText is unsupported. Use Node 22 (recommended) or a version supported by the Vite engine range."
}

$python = Join-Path $root ".venv\Scripts\python.exe"
if (-not (Test-Path $python)) {
    if (Get-Command py -ErrorAction SilentlyContinue) {
        Invoke-CheckedCommand -FilePath "py" -ArgumentList @("-3.13", "-m", "venv", ".venv")
    }
    elseif (Get-Command python -ErrorAction SilentlyContinue) {
        Invoke-CheckedCommand -FilePath "python" -ArgumentList @("-m", "venv", ".venv")
    }
    else {
        throw "Python 3.13 is required to create .venv. Install Python 3.13 and rerun this script."
    }
}

$pythonVersionText = (& $python --version 2>&1).ToString()
if ($pythonVersionText -notmatch '^Python 3\.13\.') {
    throw ".venv must use Python 3.13; found '$pythonVersionText'. Recreate .venv with Python 3.13."
}

$environmentTemplates = @(
    @{ Template = ".env.example"; Local = ".env"; Existing = @(".env") },
    @{ Template = "frontend\.env.example"; Local = "frontend\.env.local"; Existing = @("frontend\.env", "frontend\.env.local") }
)
foreach ($entry in $environmentTemplates) {
    $hasLocalEnvironment = $false
    foreach ($localPath in $entry.Existing) {
        if (Test-Path $localPath) {
            $hasLocalEnvironment = $true
            break
        }
    }

    if (-not $hasLocalEnvironment) {
        Copy-Item $entry.Template $entry.Local
        Write-Host "Created $($entry.Local) from its example. Add local credentials before starting services."
    }
}

Invoke-CheckedCommand -FilePath $python -ArgumentList @("-m", "pip", "install", "-r", "backend\requirements-dev.txt")
Invoke-CheckedCommand -FilePath "npm" -ArgumentList @("--prefix", "frontend", "ci")

Write-Host "Environment setup complete. Local environment files were left unchanged when already present."

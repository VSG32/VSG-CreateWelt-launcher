$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$proj = Join-Path $root "anticheat\VSG-Anticheat\VSG-Anticheat.csproj"
$out = Join-Path $root "build\anticheat"

Write-Host "[anticheat] dotnet publish ->" $out
New-Item -ItemType Directory -Path $out -Force | Out-Null
dotnet publish $proj -c Release -o $out --nologo
if ($LASTEXITCODE -ne 0) { throw "dotnet publish failed with exit code $LASTEXITCODE" }

$exe = Join-Path $out "VSG-Anticheat.exe"
if (-not (Test-Path $exe)) { throw "VSG-Anticheat.exe not found after publish: $exe" }
$size = (Get-Item $exe).Length / 1MB
Write-Host ("[anticheat] OK: {0} ({1:N1} MB)" -f $exe, $size)

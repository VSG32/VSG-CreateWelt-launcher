$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$modDir = Join-Path $root "mods-src\vsg-menu"
$jar = Join-Path $modDir "build\libs\vsg-menu-1.0.0.jar"

$bundledJre = Join-Path $env:APPDATA "VSG-CreateWelt\runtime\jre21"
if (Test-Path (Join-Path $bundledJre "bin\java.exe")) {
    $env:JAVA_HOME = $bundledJre
    Write-Host "[menu] JAVA_HOME=$bundledJre"
}

Write-Host "[menu] Building backgrounds and logo..."
node (Join-Path $root "scripts\build-menu-assets.mjs")
if ($LASTEXITCODE -ne 0) { throw "asset build failed" }

Push-Location $modDir
try {
    Write-Host "[menu] Gradle build..."
    & .\gradlew.bat --no-daemon build
    if ($LASTEXITCODE -ne 0) { throw "gradle build failed with exit code $LASTEXITCODE" }
} finally {
    Pop-Location
}

if (-not (Test-Path $jar)) { throw "mod jar not found: $jar" }

$targets = @(
    (Join-Path $root "resources\modpack\mods"),
    (Join-Path $env:APPDATA "VSG-CreateWelt\instances\CreateWelt\game\mods")
)
foreach ($target in $targets) {
    if (Test-Path $target) {
        Copy-Item -LiteralPath $jar -Destination $target -Force
        Write-Host "[menu] Copied to $target"
    }
}

Push-Location $root
try {
    node (Join-Path $root "scripts\prepare-resources.mjs")
} finally {
    Pop-Location
}
Write-Host "[menu] Done: $jar"

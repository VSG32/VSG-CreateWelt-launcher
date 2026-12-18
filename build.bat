@echo off
setlocal
cd /d "%~dp0"

echo === VSG-CreateWelt build ===
if not exist node_modules (
  echo Installing npm dependencies...
  call npm install
  if errorlevel 1 goto :fail
)

if not exist keys\launcher-private.pem (
  echo Generating Ed25519 keys...
  call npm run keys:init
  if errorlevel 1 goto :fail
)

echo Building anticheat...
call npm run build:anticheat
if errorlevel 1 goto :fail

echo Signing anticheat and blocklist...
call npm run sign
if errorlevel 1 goto :fail

echo Building installer...
call npm run dist
if errorlevel 1 goto :fail

echo.
echo Done. Artifacts are in the dist\ folder.
pause
exit /b 0

:fail
echo.
echo Build failed. See the log above.
pause
exit /b 1

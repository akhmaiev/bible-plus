$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "1/2 Generating app icon..." -ForegroundColor Cyan
python desktop\make_icon.py
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "2/2 Building single-file EXE via PyInstaller..." -ForegroundColor Cyan
pyinstaller `
  --noconfirm `
  --clean `
  --onefile `
  --windowed `
  --name "Bible Plus" `
  --icon "desktop\app.ico" `
  --add-data "index.html;." `
  --add-data "projector.html;." `
  --add-data "overlay.html;." `
  --add-data "stage.html;." `
  --add-data "css;css" `
  --add-data "js;js" `
  --add-data "fonts;fonts" `
  --add-data "starter;starter" `
  --add-data "desktop\app.ico;desktop" `
  --collect-all webview `
  --collect-all pythonnet `
  --collect-all clr_loader `
  desktop\app.py

if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$ExePath = Join-Path $Root "dist\Bible Plus.exe"
if (Test-Path $ExePath) {
  $SizeMB = [Math]::Round((Get-Item $ExePath).Length / 1MB, 2)
  Write-Host "DONE! $ExePath ($SizeMB MB)" -ForegroundColor Green
} else {
  Write-Error "EXE not found at $ExePath"
  exit 1
}

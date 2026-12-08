param(
  [switch]$IncludeBridge
)

$ErrorActionPreference = "Stop"

$fnnProcs = Get-Process -Name "fnn" -ErrorAction SilentlyContinue
if ($fnnProcs) {
  Write-Host "[PulseDesk] Stopping $($fnnProcs.Count) fnn.exe process(es)..." -ForegroundColor Yellow
  $fnnProcs | Stop-Process -Force
  Start-Sleep -Milliseconds 500
}

if ($IncludeBridge) {
  $conn = Get-NetTCPConnection -LocalPort 3001 -State Listen -ErrorAction SilentlyContinue
  if ($conn) {
    foreach ($pidItem in ($conn | Select-Object -ExpandProperty OwningProcess -Unique)) {
      Write-Host "[PulseDesk] Stopping Bridge listener PID $pidItem on port 3001..." -ForegroundColor Yellow
      Stop-Process -Id $pidItem -Force -ErrorAction SilentlyContinue
    }
  }
}

$remaining = @(Get-Process -Name "fnn" -ErrorAction SilentlyContinue)
if ($remaining.Count -ne 0) {
  throw "Failed to stop all fnn.exe processes ($($remaining.Count) still running)."
}
Write-Host "[PulseDesk] Verified: 0 fnn.exe processes running." -ForegroundColor Green

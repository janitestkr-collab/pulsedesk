param([switch]$IncludeBridge)

$ErrorActionPreference = 'Stop'
$logDir = Join-Path $PSScriptRoot '..\logs'
$labels = @('nodeA', 'nodeB')
if ($IncludeBridge) { $labels = @('bridge') + $labels }

foreach ($label in $labels) {
  $record = Join-Path $logDir "$label.process.json"
  if (-not (Test-Path -LiteralPath $record)) { continue }
  $saved = Get-Content -LiteralPath $record -Raw | ConvertFrom-Json
  $child = Get-Process -Id $saved.Id -ErrorAction SilentlyContinue
  $expected = if ($label -eq 'bridge') { 'node' } else { 'fnn' }
  if ($child -and $child.ProcessName -eq $expected -and
      $child.StartTime.ToUniversalTime().Ticks -eq $saved.Started) {
    Stop-Process -InputObject $child -ErrorAction Stop
    $child.WaitForExit(5000) | Out-Null
    if (-not $child.HasExited) { throw "$label is still running." }
    Write-Host "Stopped the PulseDesk $label process."
  }
}

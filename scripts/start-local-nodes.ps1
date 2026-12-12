param(
  [string]$SpikeRoot = $(if ($env:FIBER_NODES_ROOT) { $env:FIBER_NODES_ROOT } else { Join-Path (Resolve-Path (Join-Path $PSScriptRoot "..")) ".fiber-nodes" }),
  [string]$Password = $env:FIBER_SECRET_KEY_PASSWORD,
  [switch]$WithBridge
)

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$FnnBin = Join-Path $SpikeRoot "bin\fnn.exe"
$LogDir = Join-Path $RepoRoot "logs"
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

if (-not (Test-Path $FnnBin)) {
  throw "fnn.exe not found at $FnnBin. Place fnn v0.10.1 at <FIBER_NODES_ROOT>\bin\fnn.exe with nodeA/nodeB configs under <FIBER_NODES_ROOT>\nodes\, then set `$env:FIBER_NODES_ROOT or pass -SpikeRoot <path>."
}

function Invoke-FiberRpc {
  param([string]$Url, [string]$Method, [object[]]$Params = @())
  $body = @{ jsonrpc = "2.0"; id = 1; method = $Method; params = $Params } | ConvertTo-Json -Depth 10 -Compress
  $resp = Invoke-RestMethod -Uri $Url -Method Post -ContentType "application/json" -Body $body -TimeoutSec 5
  if ($resp.error) {
    throw "RPC $Method error: $($resp.error | ConvertTo-Json -Compress)"
  }
  return $resp.result
}

function Wait-FiberNode {
  param([string]$Name, [string]$Url, [int]$TimeoutSec = 30)
  $deadline = (Get-Date).AddSeconds($TimeoutSec)
  while ((Get-Date) -lt $deadline) {
    try {
      $info = Invoke-FiberRpc -Url $Url -Method "node_info"
      Write-Host "[$Name] Ready: fnn v$($info.version) pubkey=$($info.pubkey)" -ForegroundColor Green
      return $info
    } catch {
      Start-Sleep -Milliseconds 600
    }
  }
  throw "[$Name] Timed out waiting for $Url"
}

if ([string]::IsNullOrWhiteSpace($Password)) {
  throw "Set FIBER_SECRET_KEY_PASSWORD for your existing testnet nodes."
}
$ports = @(8227, 8237)
if ($WithBridge) { $ports += 3001 }
foreach ($port in $ports) {
  if (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue) {
    throw "Port $port is in use. Stop your own test instance first."
  }
}
function Save-DeskProcess($Label, $Process) {
  @{ Id = $Process.Id; Started = $Process.StartTime.ToUniversalTime().Ticks; Name = $Process.ProcessName } |
    ConvertTo-Json | Set-Content -LiteralPath (Join-Path $LogDir "$Label.process.json")
}

$env:FIBER_SECRET_KEY_PASSWORD = $Password
$env:RUST_LOG = "info"

foreach ($name in @("nodeA", "nodeB")) {
  $nodeDir = Join-Path $SpikeRoot "nodes\$name"
  $cfgPath = Join-Path $nodeDir "config.yml"
  $outLog = Join-Path $LogDir "$name.stdout.log"
  $errLog = Join-Path $LogDir "$name.stderr.log"
  if (-not (Test-Path $cfgPath)) {
    throw "Missing config for $name at $cfgPath. Ensure <FIBER_NODES_ROOT>\nodes\$name\config.yml exists, or set `$env:FIBER_NODES_ROOT / pass -SpikeRoot <path>."
  }
  Write-Host "[PulseDesk] Starting $name ($cfgPath)..." -ForegroundColor Cyan
  $child = Start-Process -FilePath $FnnBin `
    -ArgumentList @("-c", ('"' + $cfgPath + '"'), "-d", ('"' + $nodeDir + '"')) `
    -WorkingDirectory $nodeDir `
    -RedirectStandardOutput $outLog `
    -RedirectStandardError $errLog `
    -WindowStyle Hidden -PassThru
  Save-DeskProcess $name $child
}

$infoA = Wait-FiberNode -Name "nodeA" -Url "http://127.0.0.1:8227"
$infoB = Wait-FiberNode -Name "nodeB" -Url "http://127.0.0.1:8237"

$peersA = (Invoke-FiberRpc -Url "http://127.0.0.1:8227" -Method "list_peers").peers
$connected = $peersA | Where-Object { $_.pubkey -eq $infoB.pubkey }
if (-not $connected) {
  $tcpAddr = ($infoB.addresses | Where-Object { $_ -match "/tcp/" -and $_ -notmatch "/ws/" } | Select-Object -First 1)
  if (-not $tcpAddr) { $tcpAddr = $infoB.addresses[0] }
  $localAddr = $tcpAddr -replace "/ip4/0\.0\.0\.0/", "/ip4/127.0.0.1/"
  Write-Host "[PulseDesk] Connecting nodeA -> nodeB ($localAddr)..." -ForegroundColor Cyan
  Invoke-FiberRpc -Url "http://127.0.0.1:8227" -Method "connect_peer" -Params @(@{ address = $localAddr }) | Out-Null
  Start-Sleep -Milliseconds 800
}

$channels = (Invoke-FiberRpc -Url "http://127.0.0.1:8227" -Method "list_channels" -Params @(@{ pubkey = $infoB.pubkey })).channels
$ch = $channels | Where-Object { $_.state.state_name -eq 'ChannelReady' -and -not $_.funding_udt_type_script } | Select-Object -First 1
if ($ch) {
  $localCkb = [Convert]::ToInt64($ch.local_balance, 16) / 1e8
  $remoteCkb = [Convert]::ToInt64($ch.remote_balance, 16) / 1e8
  Write-Host "[PulseDesk] Channel $($ch.state.state_name): id=$($ch.channel_id) | nodeA=$($localCkb.ToString('F2')) CKB | nodeB=$($remoteCkb.ToString('F2')) CKB" -ForegroundColor Green
} else {
  Write-Warning "[PulseDesk] No ready CKB channel between nodeA and nodeB."
}

if ($WithBridge) {
  $bridgeEntry = Join-Path $RepoRoot "apps\bridge\dist\index.js"
  if (-not (Test-Path $bridgeEntry)) {
    Write-Host "[PulseDesk] Building workspace before starting bridge..." -ForegroundColor Cyan
    Push-Location $RepoRoot
    try { npm run build } finally { Pop-Location }
  }
  Write-Host "[PulseDesk] Starting Local Fiber Bridge on http://127.0.0.1:3001..." -ForegroundColor Cyan
  $bridgeChild = Start-Process -FilePath "node" `
    -ArgumentList @('"' + $bridgeEntry + '"') `
    -WorkingDirectory $RepoRoot `
    -RedirectStandardOutput (Join-Path $LogDir "bridge.stdout.log") `
    -RedirectStandardError (Join-Path $LogDir "bridge.stderr.log") `
    -WindowStyle Hidden -PassThru
  Save-DeskProcess "bridge" $bridgeChild
  Start-Sleep -Seconds 1
  $health = Invoke-RestMethod -Uri "http://127.0.0.1:3001/api/health" -TimeoutSec 5
  Write-Host "[PulseDesk] Bridge live: $($health | ConvertTo-Json -Compress)" -ForegroundColor Green
}

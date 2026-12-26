# meter.ps1 - measure the real electrical energy a command consumes, from the CPU's own RAPL counters
# exposed by the Windows Energy Metering Interface.
#
# Units were established empirically on this machine by scripts/calibrate.ps1, not assumed from a spec:
#   Energy counter = picowatt-hours (pWh)   Power counter = milliwatts (mW)   Time counter = milliseconds (ms)
# The cross-check: dEnergy-as-pWh over the interval gave 15.056 W where the independent Power counter read
# 14.977 W - 0.5% apart, two counters agreeing.
#
# The measurement itself uses only the CUMULATIVE Energy counters, read once before and once after the run,
# so the sampler contributes no observer load during the run. A power trace, when asked for, is decoration.
param(
  [Parameter(Mandatory=$true)][string]$Label,
  [Parameter(Mandatory=$true)][string]$Out,
  [string]$WorkDir = ".",
  [int]$IdleSeconds = 0,
  [Parameter(ValueFromRemainingArguments=$true)][string[]]$Command
)

$DOMAINS = @('RAPL_Package0_PKG','RAPL_Package0_PP0','RAPL_Package0_PP1','RAPL_Package0_DRAM')

function Read-Rapl {
  $s = (Get-Counter '\Energy Meter(*)\*' -ErrorAction Stop).CounterSamples
  $o = @{}
  foreach ($c in $s) { if ($c.Path -match 'energy meter\(([^)]+)\)\\(\w+)') { $o["$($Matches[1])|$($Matches[2])"] = [double]$c.CookedValue } }
  return $o
}

$a = Read-Rapl
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$exit = 0
if ($IdleSeconds -gt 0) {
  Start-Sleep -Seconds $IdleSeconds
} else {
  $prev = Get-Location; Set-Location $WorkDir
  & $Command[0] @($Command[1..($Command.Length-1)]) | Out-Null
  $exit = $LASTEXITCODE
  Set-Location $prev
}
$sw.Stop()
$b = Read-Rapl

$ms = $sw.Elapsed.TotalMilliseconds
$counterMs = $b['RAPL_Package0_PKG|Time'] - $a['RAPL_Package0_PKG|Time']
$res = [ordered]@{
  label = $Label; at = (Get-Date).ToUniversalTime().ToString('o')
  wallMs = [math]::Round($ms,1); counterMs = $counterMs; exit = $exit
  idle = ($IdleSeconds -gt 0); command = ($Command -join ' ')
  units = @{ energy = 'pWh'; power = 'mW'; time = 'ms'; note = 'established empirically by scripts/calibrate.ps1 on this machine' }
  domains = [ordered]@{}
}
foreach ($d in $DOMAINS) {
  $dE = $b["$d|Energy"] - $a["$d|Energy"]
  $res.domains[$d] = [ordered]@{
    dEnergyPwh = $dE
    wh = $dE * 1e-12
    joules = $dE * 1e-12 * 3600.0
    meanW = if ($ms -gt 0) { $dE * 1e-12 * 3600.0 / ($ms/1000.0) } else { 0 }
    powerCounterEndMw = $b["$d|Power"]
    supported = ($dE -gt 0)
  }
}
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Out) | Out-Null
$res | ConvertTo-Json -Depth 6 | Out-File -FilePath $Out -Encoding utf8
Write-Output ("[meter] {0}  {1:N1}s  PKG {2:N4} Wh  mean {3:N2} W  exit {4}" -f $Label, ($ms/1000), $res.domains['RAPL_Package0_PKG'].wh, $res.domains['RAPL_Package0_PKG'].meanW, $exit)

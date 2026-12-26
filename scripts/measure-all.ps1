# measure-all.ps1 - the measured run. Every cell of the matrix, repeated, with the CPU's own energy counters
# read once before and once after each run so the meter adds no load to what it measures.
#
# Phases per mode: "setup" answers nothing (--quiz 0) and "full" answers the whole quiz. The work's own energy is
# the difference, so the cost of standing the cube up is not charged to the answers.
param([string]$Out = "data/measured-raw.json", [int]$Repeats = 5, [int]$IdleRepeats = 5, [int]$IdleSeconds = 60)

$ErrorActionPreference = 'Stop'
$ROOT = Split-Path -Parent $PSScriptRoot
Set-Location $ROOT
$DOMAINS = @('RAPL_Package0_PKG','RAPL_Package0_PP0','RAPL_Package0_PP1','RAPL_Package0_DRAM')

function Read-Rapl {
  $s = (Get-Counter '\Energy Meter(*)\*' -ErrorAction Stop).CounterSamples
  $o = @{}
  foreach ($c in $s) { if ($c.Path -match 'energy meter\(([^)]+)\)\\(\w+)') { $o["$($Matches[1])|$($Matches[2])"] = [double]$c.CookedValue } }
  return $o
}

function Measure-Run {
  param([string]$Kind, [string]$Mode, [int]$Rounds, [int]$Quiz, [int]$Rep, [int]$Sleep = 0)
  [System.GC]::Collect(); Start-Sleep -Milliseconds 1500          # let the machine settle between runs
  $a = Read-Rapl
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  $stdout = ""
  if ($Sleep -gt 0) {
    Start-Sleep -Seconds $Sleep
  } else {
    $stdout = & node scripts/run-cube-procs.mjs --mode $Mode --rounds $Rounds --quiz $Quiz --books 6 --per 140 --out "data/run-$Mode-$Rounds-$Quiz-$Rep.json" 2>&1 | Out-String
  }
  $sw.Stop()
  $b = Read-Rapl
  $row = [ordered]@{ kind = $Kind; mode = $Mode; rounds = $Rounds; quiz = $Quiz; rep = $Rep
    at = (Get-Date).ToUniversalTime().ToString('o'); wallMs = [math]::Round($sw.Elapsed.TotalMilliseconds,1)
    counterMs = $b['RAPL_Package0_PKG|Time'] - $a['RAPL_Package0_PKG|Time']; stdout = $stdout.Trim(); domains = [ordered]@{} }
  foreach ($d in $DOMAINS) {
    $dE = $b["$d|Energy"] - $a["$d|Energy"]
    $row.domains[$d] = [ordered]@{ dEnergyPwh = $dE; wh = $dE * 1e-12
      meanW = if ($sw.Elapsed.TotalSeconds -gt 0) { $dE * 1e-12 * 3600.0 / $sw.Elapsed.TotalSeconds } else { 0 }
      powerCounterEndMw = $b["$d|Power"] }
  }
  Write-Host ("  {0,-7} {1,-6} r{2} q{3} rep{4}  {5,6:N1}s  PKG {6:N5} Wh  {7:N2} W" -f $Kind,$Mode,$Rounds,$Quiz,$Rep,($sw.Elapsed.TotalSeconds),$row.domains['RAPL_Package0_PKG'].wh,$row.domains['RAPL_Package0_PKG'].meanW)
  return $row
}

$rows = [System.Collections.ArrayList]::new()
Write-Host "== idle baseline =="
for ($r = 1; $r -le $IdleRepeats; $r++) { [void]$rows.Add((Measure-Run -Kind 'idle' -Mode 'idle' -Rounds 0 -Quiz 0 -Rep $r -Sleep $IdleSeconds)) }

Write-Host "== setup only (--quiz 0) =="
foreach ($m in @('omega','ring','alone','single')) { for ($r = 1; $r -le $Repeats; $r++) { [void]$rows.Add((Measure-Run -Kind 'setup' -Mode $m -Rounds 3 -Quiz 0 -Rep $r)) } }

Write-Host "== full runs =="
foreach ($m in @('omega','ring','alone','single')) { for ($r = 1; $r -le $Repeats; $r++) { [void]$rows.Add((Measure-Run -Kind 'full' -Mode $m -Rounds 3 -Quiz 20 -Rep $r)) } }

Write-Host "== the rounds ladder (E5) =="
foreach ($rd in @(1,2)) { for ($r = 1; $r -le 3; $r++) { [void]$rows.Add((Measure-Run -Kind 'full' -Mode 'ring' -Rounds $rd -Quiz 20 -Rep $r)) } }

$payload = [ordered]@{ v = 'konomi-energy-proof/measured-1'; at = (Get-Date).ToUniversalTime().ToString('o')
  host = @{ cpu = (Get-CimInstance Win32_Processor).Name; cores = (Get-CimInstance Win32_Processor).NumberOfCores
    logical = (Get-CimInstance Win32_Processor).NumberOfLogicalProcessors
    ramGB = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory/1GB,1)
    gpu = (Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name) -join '; '
    os = (Get-CimInstance Win32_OperatingSystem).Caption }
  units = @{ energy = 'pWh'; power = 'mW'; time = 'ms' }
  idleSeconds = $IdleSeconds; repeats = $Repeats; rows = @($rows) }
New-Item -ItemType Directory -Force -Path (Split-Path -Parent (Join-Path $ROOT $Out)) | Out-Null
$payload | ConvertTo-Json -Depth 8 | Out-File -FilePath (Join-Path $ROOT $Out) -Encoding utf8
Write-Host ("DONE - {0} runs -> {1}" -f $rows.Count, $Out)

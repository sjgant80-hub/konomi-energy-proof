# e1-counters.ps1 - claim E1 as it was sealed: "the two agree within 5% OVER THE SAME INTERVAL".
#
# The matrix recorded the power counter only at each run's end, which is an endpoint sample, not an interval mean -
# a looser comparison than the claim asks for. This measures both as interval means over the same window:
#   from the cumulative ENERGY counter : dEnergy(pWh) -> Wh -> J / seconds = mean watts
#   from the separate POWER counter    : the mean of its samples across that same window
# Both idle and loaded windows, because an instrument that only agrees at idle is not an instrument.
param([int]$Seconds = 30, [int]$Repeats = 3, [string]$Out = "data/e1-counters.json")

$ROOT = Split-Path -Parent $PSScriptRoot; Set-Location $ROOT
$PKG = 'RAPL_Package0_PKG'
function Rapl { $s=(Get-Counter '\Energy Meter(*)\*' -ErrorAction Stop).CounterSamples; $o=@{}
  foreach($c in $s){ if($c.Path -match 'energy meter\(([^)]+)\)\\(\w+)'){ $o["$($Matches[1])|$($Matches[2])"]=[double]$c.CookedValue } }; $o }

$rows=@()
foreach ($load in @($false,$true)) {
  for ($r=1; $r -le $Repeats; $r++) {
    $job = $null
    if ($load) { $job = Start-Job -ScriptBlock { param($n) $e=(Get-Date).AddSeconds($n); while((Get-Date) -lt $e){ $x=0.0; for($i=0;$i -lt 300000;$i++){ $x+=[math]::Sqrt($i) } } } -ArgumentList ($Seconds+4) }
    Start-Sleep -Milliseconds 800
    $a = Rapl; $sw=[System.Diagnostics.Stopwatch]::StartNew(); $samples=@()
    while ($sw.Elapsed.TotalSeconds -lt $Seconds) {
      $samples += [double](Get-Counter "\Energy Meter($PKG)\Power" -ErrorAction Stop).CounterSamples[0].CookedValue
      Start-Sleep -Milliseconds 400
    }
    $sw.Stop(); $b = Rapl
    if ($job) { Stop-Job $job -ErrorAction SilentlyContinue; Remove-Job $job -Force -ErrorAction SilentlyContinue }
    $dE = $b["$PKG|Energy"] - $a["$PKG|Energy"]
    $secs = $sw.Elapsed.TotalSeconds
    $fromEnergy = $dE * 1e-12 * 3600.0 / $secs
    $fromPower  = ($samples | Measure-Object -Average).Average / 1000.0
    $diff = 100.0 * [math]::Abs($fromEnergy - $fromPower) / [math]::Max($fromEnergy, $fromPower)
    $rows += [ordered]@{ load=$load; rep=$r; seconds=[math]::Round($secs,2); samples=$samples.Count
      fromEnergyW=$fromEnergy; fromPowerW=$fromPower; diffPct=$diff }
    Write-Host ("  {0,-7} rep{1}  {2,5:N1}s  n={3,-3}  energy-counter {4,6:N2} W   power-counter {5,6:N2} W   apart {6,5:N2}%" -f $(if($load){"loaded"}else{"idle"}),$r,$secs,$samples.Count,$fromEnergy,$fromPower,$diff)
  }
}
$payload = [ordered]@{ v='konomi-energy-proof/e1-1'; at=(Get-Date).ToUniversalTime().ToString('o')
  method='both counters as interval means over the same window, as claim E1 was sealed'
  tolerancePct=5; seconds=$Seconds; rows=@($rows) }
$payload | ConvertTo-Json -Depth 6 | Out-File -FilePath (Join-Path $ROOT $Out) -Encoding utf8
$worst = ($rows | ForEach-Object { $_.diffPct } | Measure-Object -Maximum).Maximum
Write-Host ("E1: worst {0:N2}% against a 5% bar -> {1}" -f $worst, $(if($worst -le 5){"PASS"}else{"FAIL"}))

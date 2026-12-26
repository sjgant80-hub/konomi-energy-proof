# calibrate.ps1 - establish the units of the Windows EMI / Intel RAPL energy counters empirically.
# Reads (Energy, Time, Power) before and after a known busy interval and prints the candidate conversions,
# so the kernel never has to assume a unit from a spec it cannot verify on this machine.
param([int]$Seconds = 20, [switch]$Idle)

function Read-Rapl {
  $s = (Get-Counter '\Energy Meter(*)\*' -ErrorAction Stop).CounterSamples
  $o = @{}
  foreach ($c in $s) {
    if ($c.Path -match 'energy meter\(([^)]+)\)\\(\w+)') { $o["$($Matches[1])|$($Matches[2])"] = [double]$c.CookedValue }
  }
  $o['wall'] = [double]([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())
  return $o
}

$a = Read-Rapl
if (-not $Idle) {
  $jobs = 1..12 | ForEach-Object { Start-Job -ScriptBlock { $e=(Get-Date).AddSeconds($using:Seconds); $x=0.0; while((Get-Date) -lt $e){ for($i=0;$i -lt 200000;$i++){ $x += [math]::Sqrt($i) } } } }
  Wait-Job $jobs -Timeout ($Seconds + 30) | Out-Null; Remove-Job $jobs -Force
} else { Start-Sleep -Seconds $Seconds }

$b = Read-Rapl
$dtWall = ($b['wall'] - $a['wall']) / 1000.0
Write-Output ("wall seconds: {0:N3}" -f $dtWall)
foreach ($dom in @('RAPL_Package0_PKG','RAPL_Package0_PP0','RAPL_Package0_PP1','RAPL_Package0_DRAM')) {
  $dE = $b["$dom|Energy"] - $a["$dom|Energy"]
  $dT = $b["$dom|Time"]   - $a["$dom|Time"]
  $pw = $b["$dom|Power"]
  Write-Output ""
  Write-Output "=== $dom ==="
  Write-Output ("  dEnergy raw      : {0}" -f $dE)
  Write-Output ("  dTime raw        : {0}   (as 100ns -> {1:N3} s)" -f $dT, ($dT * 1e-7))
  Write-Output ("  Power counter    : {0:N3}   (as mW -> {1:N3} W)" -f $pw, ($pw/1000.0))
  if ($dtWall -gt 0) {
    Write-Output ("  if Energy=pWh    : {0:N3} W" -f ($dE * 1e-12 * 3600.0 / $dtWall))
    Write-Output ("  if Energy=pJ     : {0:N3} W" -f ($dE * 1e-12 / $dtWall))
    Write-Output ("  if Energy=uJ     : {0:N3} W" -f ($dE * 1e-6  / $dtWall))
    Write-Output ("  if Energy=nJ     : {0:N3} W" -f ($dE * 1e-9  / $dtWall))
  }
}

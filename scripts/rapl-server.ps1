# rapl-server.ps1 - a long-lived reader for the processor's own energy counters.
# Started once, it answers each line on stdin with one line of JSON. The counters are opened as .NET
# PerformanceCounter objects ONCE and then read by RawValue, which is the cumulative figure the hardware holds and
# costs microseconds - Get-Counter re-opens the whole set and carries about a second of sampling latency, which is
# far too slow to mark a phase boundary inside a run.
#
# This is the fix for round 1's E2 red: the work's energy was a difference between two separately measured runs,
# so the machine's idle floor lived in the gap. Now both boundaries are read inside one run.
$ErrorActionPreference = 'Stop'
$ids = @('RAPL_Package0_PKG','RAPL_Package0_PP0','RAPL_Package0_PP1','RAPL_Package0_DRAM')
$counters = @{}
foreach ($d in $ids) {
  foreach ($c in @('Energy','Time')) {
    try {
      $pc = New-Object System.Diagnostics.PerformanceCounter('Energy Meter', $c, $d, $true)
      [void]$pc.RawValue
      $counters["$d|$c"] = $pc
    } catch { }
  }
}
Write-Output 'READY'
while ($null -ne ($line = [Console]::In.ReadLine())) {
  if ($line -eq 'quit') { break }
  try {
    $sw = [Diagnostics.Stopwatch]::StartNew()
    $parts = New-Object System.Collections.Generic.List[string]
    foreach ($d in $ids) {
      $e = if ($counters.ContainsKey("$d|Energy")) { $counters["$d|Energy"].RawValue } else { 0 }
      $t = if ($counters.ContainsKey("$d|Time"))   { $counters["$d|Time"].RawValue }   else { 0 }
      $parts.Add('"' + $d + '":{"energy":' + $e + ',"time":' + $t + '}')
    }
    $sw.Stop()
    Write-Output ('{"ok":true,"at":' + [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() + ',"readUs":' + [int]($sw.Elapsed.TotalMilliseconds*1000) + ',' + ($parts -join ',') + '}')
  } catch { Write-Output ('{"ok":false,"error":"' + ($_.Exception.Message -replace '"','') + '"}') }
}

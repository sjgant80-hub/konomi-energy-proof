param()
$ROOT="C:\Users\sjgan\konomi-energy-proof"; Set-Location $ROOT
$PKG='RAPL_Package0_PKG'
function Rapl { $s=(Get-Counter '\Energy Meter(*)\*' -ErrorAction Stop).CounterSamples; $o=@{}
  foreach($c in $s){ if($c.Path -match 'energy meter\(([^)]+)\)\\(\w+)'){ $o["$($Matches[1])|$($Matches[2])"]=[double]$c.CookedValue } }; $o }
$rows=@()
foreach ($mode in @('omega','ring')) {
  foreach ($kind in @('setup','full')) {
    for ($r=1; $r -le 3; $r++) {
      [System.GC]::Collect(); Start-Sleep -Milliseconds 1500
      $q = if ($kind -eq 'setup') { 0 } else { 20 }
      $rep = if ($kind -eq 'setup') { 1 } else { 8 }
      $a = Rapl; $sw=[System.Diagnostics.Stopwatch]::StartNew()
      & node scripts/run-cube-procs.mjs --mode $mode --rounds 3 --quiz $q --books 6 --per 140 --repeat $rep --out "data/sec-$mode-$kind-$r.json" | Out-Null
      $sw.Stop(); $b = Rapl
      $dE = $b["$PKG|Energy"] - $a["$PKG|Energy"]
      $rows += [ordered]@{ mode=$mode; kind=$kind; rep=$r; quizRepeat=$rep; wallMs=[math]::Round($sw.Elapsed.TotalMilliseconds,1)
        wh=$dE*1e-12; meanW=$dE*1e-12*3600.0/$sw.Elapsed.TotalSeconds }
      Write-Host ("  {0,-6} {1,-6} rep{2}  x{3}  {4,6:N1}s  PKG {5:N5} Wh  {6:N2} W" -f $mode,$kind,$r,$rep,$sw.Elapsed.TotalSeconds,($dE*1e-12),($dE*1e-12*3600.0/$sw.Elapsed.TotalSeconds))
    }
  }
}
$p=[ordered]@{ v='konomi-energy-proof/secondary-1'; at=(Get-Date).ToUniversalTime().ToString('o')
  note='SECONDARY measurement. The same sealed corpus, the same sealed questions, put through the cube eight times over so the work phase is long against the setup and the machine idle noise does not drown the subtraction. The --repeat flag was added after the seal, so this is never the primary result.'
  rows=@($rows) }
$p | ConvertTo-Json -Depth 6 | Out-File -FilePath (Join-Path $ROOT "data/secondary-raw.json") -Encoding utf8
Write-Host "SECONDARY DONE"

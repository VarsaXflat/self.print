$p = "app\admin\page.tsx"
$s = Get-Content -LiteralPath $p -Raw

Copy-Item -LiteralPath $p -Destination ($p + ".BEFORE-AUTO-AUDIO-FINAL.bak") -Force

$old = @"
    if(r.ok){
      setOk(true);
      return;
    }
"@

$new = @"
    if(r.ok){
      setOk(true);
      setAudioOn(true);
      try {
        const C = window.AudioContext || (window as any).webkitAudioContext;
        if(C){
          if(!audio.current){
            audio.current = new C();
          }
          await audio.current.resume();
        }
      } catch {}
      return;
    }
"@

if(-not $s.Contains($old)){
    Write-Host "BLOK LOGIN TIDAK DITEMUKAN"
    exit 1
}

$s = $s.Replace($old,$new)

Set-Content -LiteralPath $p -Value $s -Encoding UTF8

Write-Host "AUTO AUDIO SETELAH LOGIN BERHASIL DIPASANG"
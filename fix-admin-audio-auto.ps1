$p = "app\admin\page.tsx"
$s = Get-Content -LiteralPath $p -Raw

Copy-Item -LiteralPath $p -Destination ($p + ".BEFORE-AUDIO-AUTO-FINAL.bak") -Force

$old = 'useEffect(()=>{if(!audioOn||!alertJobs.length){if(audio.current){clearInterval(audio.current);audio.current=null}return}const beep=()=>{try{const C=window.AudioContext;const c=new C();const o=c.createOscillator();const g=c.createGain();o.frequency.value=880;g.gain.value=.08;o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+.25)}catch{}};beep();audio.current=setInterval(beep,800);return()=>{if(audio.current)clearInterval(audio.current)}},[audioOn,alertJobs.length]);'

$new = @'
useEffect(()=>{
  if(!alertJobs.length){
    if(audio.current && audio.current.interval){
      clearInterval(audio.current.interval);
      audio.current.interval=null;
    }
    return;
  }

  const beep=()=>{
    try{
      const C=window.AudioContext || (window as any).webkitAudioContext;
      if(!C)return;

      const c=audio.current?.context || new C();
      if(!audio.current)audio.current={context:c,interval:null};

      if(c.state==="suspended")c.resume();

      const o=c.createOscillator();
      const g=c.createGain();
      o.frequency.value=880;
      g.gain.value=.08;
      o.connect(g);
      g.connect(c.destination);
      o.start();
      o.stop(c.currentTime+.25);
    }catch{}
  };

  beep();

  if(!audio.current?.interval){
    audio.current=audio.current||{};
    audio.current.interval=setInterval(beep,800);
  }

  return()=>{
    if(audio.current?.interval){
      clearInterval(audio.current.interval);
      audio.current.interval=null;
    }
  };
},[alertJobs.length]);
'@

if(-not $s.Contains($old)){
    Write-Host "BLOK AUDIO LAMA TIDAK DITEMUKAN"
    exit 1
}

$s=$s.Replace($old,$new)

Set-Content -LiteralPath $p -Value $s -Encoding UTF8

Write-Host "AUDIO ADMIN SEKARANG BERDASARKAN ALERT JOB"
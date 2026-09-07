$p = 'app\admin\page.tsx'
$s = Get-Content -LiteralPath $p -Raw

Copy-Item -LiteralPath $p -Destination ($p + '.BEFORE-SAVE-FINAL-FIX.bak') -Force

$a = $s.IndexOf('async function save(body:any){')
$b = $s.IndexOf('async function verify', $a)

if ($a -lt 0 -or $b -lt 0) {
    Write-Host 'SAVE BLOCK TIDAK DITEMUKAN'
    exit 1
}

$new = @'
async function save(body:any){
    try{
      const r=await fetch("/api/admin/settings",{
        method:"POST",
        headers:{"Content-Type":"application/json","x-admin-pin":pin},
        body:JSON.stringify(body)
      });
      if(r.status===401){
        setOk(false);
        setMessage("PIN administrator salah atau sudah berubah.");
        return false;
      }
      if(!r.ok){
        setMessage("Gagal menyimpan pengaturan.");
        return false;
      }
      const data=await r.json();
      setSettings(data);
      if(body.prices){
        setPriceDraft(data.prices||body.prices);
      }
      setMessage("Pengaturan berhasil disimpan.");
      return true;
    }catch{
      setMessage("Gagal menyimpan pengaturan.");
      return false;
    }
  }

'@

$s = $s.Substring(0,$a) + $new + $s.Substring($b)

$oldButton = 'onClick={()=>save({prices:priceDraft})}'
$newButton = 'onClick={async()=>{const saved=await save({prices:priceDraft});if(saved)setPriceEditing(false)}}'

if ($s.Contains($oldButton)) {
    $s = $s.Replace($oldButton,$newButton)
} else {
    Write-Host 'BUTTON LAMA TIDAK DITEMUKAN - mungkin sudah diperbaiki'
}

Set-Content -LiteralPath $p -Value $s -Encoding UTF8

Write-Host 'SAVE FINAL FIX APPLIED'
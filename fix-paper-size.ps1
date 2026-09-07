$p="app\page.tsx"
$s=Get-Content -LiteralPath $p -Raw
Copy-Item -LiteralPath $p -Destination ($p+".BEFORE-PAPER-SIZE-FIX.bak") -Force

$old='<label>Ukuran<select value={size} onChange={e=>setSize(e.target.value)}><option value="A4">A4</option><option value="F4">F4</option>{(settings.printer.paperSizes||[]).map((x:string)=><option key={`p-${x}`} value={x}>{x}</option>)}</select><small>Default admin: {settings.defaultPaper}.</small></label>'

$new='<label>Ukuran<select value={size} onChange={e=>setSize(e.target.value)}><option value="A4">A4</option><option value="F4">F4</option></select><small>Ukuran kertas yang tersedia: A4 atau F4.</small></label>'

if(-not $s.Contains($old)){
    Write-Host "TARGET UKURAN KERTAS TIDAK DITEMUKAN"
    exit 1
}

$s=$s.Replace($old,$new)

Set-Content -LiteralPath $p -Value $s -Encoding UTF8

Write-Host "UKURAN KERTAS BERHASIL DIBATASI KE A4 DAN F4"
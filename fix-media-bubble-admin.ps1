$p = "app\page.tsx"
$s = Get-Content -LiteralPath $p -Raw

Copy-Item -LiteralPath $p -Destination ($p + ".BEFORE-MEDIA-BUBBLE-ADMIN.bak") -Force

$start = $s.IndexOf("<label>Media")
$end = $s.IndexOf("</label>", $start)

if ($start -lt 0 -or $end -lt 0) {
    Write-Host "BLOK MEDIA KONSUMEN TIDAK DITEMUKAN"
    exit 1
}

$end = $end + 8

$newBlock = @"
<label>Media<select value={media} onChange={e=>setMedia(e.target.value)}><option value="hvs">Plain paper</option><option value="matte">Matte paper</option><option value="premium_glossy">Premium Glossy</option><option value="photo_glossy">Photo Paper Glossy</option></select><small>Jenis media/kertas printer. <span className="media-info-bubble" title="Plain paper = HVS untuk dokumen umum. Matte paper = kertas doff sejenis kertas sampul. Jika ingin request warna tertentu untuk Matte paper, tuliskan detailnya pada Note / Catatan. Premium Glossy = kertas foto glossy sekitar 200 gsm, lebih tipis. Photo Paper Glossy = kertas foto glossy sekitar 260 gsm, lebih tebal dan memiliki tekstur.">i</span></small></label>
"@

$s = $s.Substring(0, $start) + $newBlock + $s.Substring($end)

Set-Content -LiteralPath $p -Value $s -Encoding UTF8

Write-Host "KONSUMEN MEDIA + BUBBLE DIPERBAIKI"


$p = "app\admin\page.tsx"
$s = Get-Content -LiteralPath $p -Raw

Copy-Item -LiteralPath $p -Destination ($p + ".BEFORE-MEDIA-LABEL.bak") -Force

$marker = 'const money=(n:number)=>`Rp ${Number(n||0).toLocaleString("id-ID")}`;'

if (-not $s.Contains($marker)) {
    Write-Host "MARKER ADMIN TIDAK DITEMUKAN"
    exit 1
}

if (-not $s.Contains("const mediaLabel=")) {
    $helper = 'const mediaLabel=(m:any)=>({hvs:"Plain paper",matte:"Matte paper",premium_glossy:"Premium Glossy",photo_glossy:"Photo Paper Glossy"}[m]||m||"-");'
    $s = $s.Replace($marker, $marker + $helper)
}

$old1 = "{j.media}"
$new1 = "{mediaLabel(j.media)}"

if ($s.Contains($old1)) {
    $s = $s.Replace($old1, $new1)
}
else {
    Write-Host "MEDIA ADMIN TIDAK DITEMUKAN"
    exit 1
}

Set-Content -LiteralPath $p -Value $s -Encoding UTF8

Write-Host "ADMIN MEDIA LABEL DIPERBAIKI"
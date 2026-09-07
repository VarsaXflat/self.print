$p = "app\page.tsx"

$s = Get-Content -LiteralPath $p -Raw

Copy-Item -LiteralPath $p -Destination ($p + ".BEFORE-MEDIA-FINAL-DESCRIPTION.bak") -Force

$start = $s.IndexOf("<label>Media")
$end = $s.IndexOf("</label>", $start)

if ($start -lt 0) {
    Write-Host "LABEL MEDIA TIDAK DITEMUKAN"
    exit 1
}

if ($end -lt 0) {
    Write-Host "PENUTUP LABEL MEDIA TIDAK DITEMUKAN"
    exit 1
}

$end = $end + 8

$newBlock = @"
<label>Media<select value={media} onChange={e=>setMedia(e.target.value)}><option value="hvs">Plain paper</option><option value="matte">Matte paper</option><option value="premium_glossy">Premium Glossy</option><option value="photo_glossy">Photo Paper Glossy</option></select><small>Jenis media/kertas printer. <span title="Plain paper = HVS untuk dokumen umum. Matte paper = kertas doff sejenis kertas sampul; jika ingin warna tertentu, tuliskan request pada Note/Catatan. Premium Glossy = kertas foto glossy sekitar 200 gsm, lebih tipis. Photo Paper Glossy = kertas foto glossy sekitar 260 gsm dengan tekstur dan lebih tebal.">ⓘ</span></small></label>
"@

$s = $s.Substring(0, $start) + $newBlock + $s.Substring($end)

Set-Content -LiteralPath $p -Value $s -Encoding UTF8

Write-Host "MEDIA FINAL + BUBBLE NOTE BERHASIL DIPASANG"
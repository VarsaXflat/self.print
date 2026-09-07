$p = "app\page.tsx"

$s = Get-Content -LiteralPath $p -Raw

Copy-Item -LiteralPath $p -Destination ($p + ".BEFORE-MEDIA-SAFE-2.bak") -Force

$start = $s.IndexOf("<label>Media")
$end = $s.IndexOf("</label>", $start)

if ($start -lt 0) {
    Write-Host "LABEL MEDIA TIDAK DITEMUKAN"
    exit 1
}

if ($end -lt 0) {
    Write-Host "PENUTUP MEDIA TIDAK DITEMUKAN"
    exit 1
}

$end = $end + 8

$newBlock = @"
<label>Media<select value={media} onChange={e=>setMedia(e.target.value)}><option value="hvs">Plain paper</option><option value="photo_quality">Epson Photo Quality Ink Jet Paper</option><option value="matte">Epson Matte</option><option value="ultra_glossy">Epson Ultra Glossy</option><option value="premium_glossy">Epson Premium Glossy</option><option value="premium_semigloss">Epson Premium Semigloss</option><option value="photo_glossy">Photo Paper Glossy</option><option value="envelope">Envelope</option></select><small>Jenis media/kertas printer.</small></label>
"@

$s = $s.Substring(0, $start) + $newBlock + $s.Substring($end)

Set-Content -LiteralPath $p -Value $s -Encoding UTF8

Write-Host "MEDIA TYPE BERHASIL DIUBAH"
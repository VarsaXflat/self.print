# ============================================================
# FIX MEDIA KONSUMEN + ADMIN - FINAL
# ============================================================

$ErrorActionPreference = "Stop"

# ------------------------------------------------------------
# 1. KONSUMEN
# ------------------------------------------------------------

$p = "app\page.tsx"

if (-not (Test-Path $p)) {
    Write-Host "app\page.tsx TIDAK DITEMUKAN"
    exit 1
}

$s = Get-Content -LiteralPath $p -Raw

Copy-Item -LiteralPath $p `
    -Destination ($p + ".BEFORE-MEDIA-ADMIN-FINAL.bak") `
    -Force

$start = $s.IndexOf("<label>Media")
$end = $s.IndexOf("</label>", $start)

if ($start -lt 0 -or $end -lt 0) {
    Write-Host "BLOK MEDIA KONSUMEN TIDAK DITEMUKAN"
    exit 1
}

$end = $end + 8

$newBlock = @'
<label>Media<select value={media} onChange={e=>setMedia(e.target.value)}><option value="hvs">Plain paper</option><option value="matte">Matte paper</option><option value="premium_glossy">Premium Glossy</option><option value="photo_glossy">Photo Paper Glossy</option></select><small>Jenis media/kertas printer. <span className="media-info-bubble" title="Plain paper = HVS untuk dokumen umum. Matte paper = kertas doff sejenis kertas sampul. Jika ingin request warna tertentu untuk Matte paper, tuliskan detailnya pada Note / Catatan. Premium Glossy = kertas foto glossy sekitar 200 gsm, lebih tipis. Photo Paper Glossy = kertas foto glossy sekitar 260 gsm, lebih tebal dan memiliki tekstur.">i</span></small></label>
'@

$s = $s.Substring(0, $start) + $newBlock + $s.Substring($end)

Set-Content -LiteralPath $p -Value $s -Encoding UTF8

Write-Host "KONSUMEN MEDIA OK"


# ------------------------------------------------------------
# 2. ADMIN
# ------------------------------------------------------------

$p = "app\admin\page.tsx"

if (-not (Test-Path $p)) {
    Write-Host "app\admin\page.tsx TIDAK DITEMUKAN"
    exit 1
}

$s = Get-Content -LiteralPath $p -Raw

Copy-Item -LiteralPath $p `
    -Destination ($p + ".BEFORE-MEDIA-ADMIN-FINAL.bak") `
    -Force

# Hapus helper mediaLabel lama jika ada
$s = [regex]::Replace(
    $s,
    'const mediaLabel=\(m:any\)=>.*?;',
    ''
)

# Pasang helper yang benar setelah money()
$marker = 'const money=(n:number)=>`Rp ${Number(n||0).toLocaleString("id-ID")}`;'

if (-not $s.Contains($marker)) {
    Write-Host "MARKER MONEY ADMIN TIDAK DITEMUKAN"
    exit 1
}

$helper = @'
const mediaLabel=(m:any)=>({
  hvs:"Plain paper",
  matte:"Matte paper",
  premium_glossy:"Premium Glossy",
  photo_glossy:"Photo Paper Glossy"
}[m]||m||"-");
'@

$s = $s.Replace($marker, $marker + $helper)


# ------------------------------------------------------------
# Ganti semua tampilan j.media
# ------------------------------------------------------------

$s = $s.Replace(
    '{j.media}',
    '{mediaLabel(j.media)}'
)


# ------------------------------------------------------------
# Jika ada media langsung dalam template lain
# ------------------------------------------------------------

$s = $s.Replace(
    'media: {j.media}',
    'media: {mediaLabel(j.media)}'
)


Set-Content -LiteralPath $p -Value $s -Encoding UTF8

Write-Host "ADMIN MEDIA LABEL OK"


# ------------------------------------------------------------
# 3. CSS BUBBLE
# ------------------------------------------------------------

$css = "app\globals.css"

if (-not (Test-Path $css)) {
    Write-Host "app\globals.css TIDAK DITEMUKAN"
    exit 1
}

$c = Get-Content -LiteralPath $css -Raw

Copy-Item -LiteralPath $css `
    -Destination ($css + ".BEFORE-MEDIA-BUBBLE-FINAL.bak") `
    -Force

# Bersihkan CSS bubble yang mungkin rusak
$c = [regex]::Replace(
    $c,
    '(?s)\.media-info-bubble\s*\{.*?\}',
    ''
)

$c = $c.TrimEnd()

$cssRule = @'

.media-info-bubble{
display:inline-flex;
align-items:center;
justify-content:center;
width:18px;
height:18px;
margin-left:6px;
border-radius:50%;
border:1px solid currentColor;
font-size:11px;
font-weight:700;
cursor:help;
vertical-align:middle;
}
'@

$c = $c + $cssRule

Set-Content -LiteralPath $css -Value $c -Encoding UTF8

Write-Host "BUBBLE CSS OK"

Write-Host ""
Write-Host "======================================"
Write-Host "MEDIA ADMIN + BUBBLE FINAL BERHASIL"
Write-Host "======================================"
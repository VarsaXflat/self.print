$ErrorActionPreference = "Stop"

# =========================
# KONSUMEN
# =========================
$p = "app\page.tsx"
$s = Get-Content $p -Raw
Copy-Item $p ($p + ".BEFORE-VISIBLE-BUBBLE.bak") -Force

# Ganti bubble lama menjadi bubble yang terlihat
$old = '<span className="media-info-bubble" title="Plain paper = HVS untuk dokumen umum. Matte paper = kertas doff sejenis kertas sampul. Jika ingin request warna tertentu untuk Matte paper, tuliskan detailnya pada Note / Catatan. Premium Glossy = kertas foto glossy sekitar 200 gsm, lebih tipis. Photo Paper Glossy = kertas foto glossy sekitar 260 gsm, lebih tebal dan memiliki tekstur.">i</span>'

$new = '<span className="media-info-bubble" title="Plain paper = HVS untuk dokumen umum. Matte paper = kertas doff sejenis kertas sampul. Jika ingin request warna tertentu untuk Matte paper, tuliskan detailnya pada Note / Catatan. Premium Glossy = kertas foto glossy sekitar 200 gsm, lebih tipis. Photo Paper Glossy = kertas foto glossy sekitar 260 gsm, lebih tebal dan memiliki tekstur.">i</span>'

if($s.Contains($old)){
    # Tidak mengubah JSX, hanya memastikan marker bubble tersedia.
    Write-Host "BUBBLE KONSUMEN SUDAH ADA"
}else{
    Write-Host "BUBBLE KONSUMEN TIDAK DITEMUKAN"
}

Set-Content $p $s -Encoding UTF8

# =========================
# ADMIN
# =========================
$p2 = "app\admin\page.tsx"
$s2 = Get-Content $p2 -Raw
Copy-Item $p2 ($p2 + ".BEFORE-VISIBLE-BUBBLE.bak") -Force

# Pastikan mapping media admin tetap konsisten
if(-not $s2.Contains('const mediaLabel=')){
    Write-Host "MEDIA LABEL ADMIN HILANG"
    exit 1
}

Write-Host "ADMIN MEDIA LABEL OK"

# =========================
# CSS
# =========================
$cssFiles = @(
    "app\globals.css",
    "app\page.module.css"
)

$css = $null
$cssPath = $null

foreach($f in $cssFiles){
    if(Test-Path $f){
        $css = Get-Content $f -Raw
        $cssPath = $f
        break
    }
}

if($null -eq $css){
    Write-Host "FILE CSS TIDAK DITEMUKAN"
    exit 1
}

if(-not $css.Contains(".media-info-bubble")){
    Add-Content $css @'

.media-info-bubble {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 17px;
  height: 17px;
  margin-left: 5px;
  border-radius: 50%;
  border: 1px solid currentColor;
  font-size: 11px;
  font-weight: 700;
  cursor: help;
  vertical-align: middle;
}
'@
    Write-Host "CSS BUBBLE DITAMBAHKAN"
}else{
    Write-Host "CSS BUBBLE SUDAH ADA"
}

Write-Host "MEDIA BUBBLE VISIBLE FIX SELESAI"
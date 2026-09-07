$p="app\page.tsx"
$s=Get-Content -LiteralPath $p -Raw
Copy-Item $p ($p+".BEFORE-BUBBLE-VISIBLE.bak") -Force

$old=' <span className="media-info-bubble" title="Plain paper = HVS untuk dokumen umum. Matte paper = kertas doff sejenis kertas sampul. Jika ingin request warna tertentu untuk Matte paper, tuliskan detailnya pada Note / Catatan. Premium Glossy = kertas foto glossy sekitar 200 gsm, lebih tipis. Photo Paper Glossy = kertas foto glossy sekitar 260 gsm, lebih tebal dan memiliki tekstur.">i</span>'

$new=' <span className="media-info-wrap"><span className="media-info-bubble">i</span><span className="media-info-note">Plain paper = HVS untuk dokumen umum. Matte paper = kertas doff sejenis kertas sampul. Jika ingin request warna tertentu untuk Matte paper, tuliskan detailnya pada Note / Catatan. Premium Glossy = kertas foto glossy sekitar 200 gsm, lebih tipis. Photo Paper Glossy = kertas foto glossy sekitar 260 gsm, lebih tebal dan memiliki tekstur.</span></span>'

if(-not $s.Contains($old)){
    Write-Host "TARGET BUBBLE TIDAK DITEMUKAN"
    exit 1
}

$s=$s.Replace($old,$new)
Set-Content -LiteralPath $p -Value $s -Encoding UTF8

$css="app\globals.css"
$c=Get-Content -LiteralPath $css -Raw
Copy-Item $css ($css+".BEFORE-BUBBLE-VISIBLE.bak") -Force

$c=[regex]::Replace($c,'(?s)\.media-info-bubble\s*\{.*?\}','')

$c=$c.TrimEnd()+@'

.media-info-wrap{
position:relative;
display:inline-flex;
align-items:center;
margin-left:5px;
}

.media-info-bubble{
display:inline-flex;
align-items:center;
justify-content:center;
width:18px;
height:18px;
border-radius:50%;
border:1px solid currentColor;
font-size:11px;
font-weight:700;
cursor:help;
vertical-align:middle;
}

.media-info-note{
display:none;
position:absolute;
left:25px;
top:50%;
transform:translateY(-50%);
width:300px;
padding:10px 12px;
border-radius:10px;
background:#111827;
color:#fff;
font-size:12px;
line-height:1.45;
font-weight:400;
z-index:50;
box-shadow:0 6px 20px rgba(0,0,0,.18);
}

.media-info-wrap:hover .media-info-note{
display:block;
}
'@

Set-Content -LiteralPath $css -Value $c -Encoding UTF8

Write-Host "BUBBLE NOTE VISIBLE BERHASIL DIPASANG"
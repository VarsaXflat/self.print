$p="app\admin\page.tsx"
$s=Get-Content -LiteralPath $p -Raw

Copy-Item -LiteralPath $p -Destination ($p+".BEFORE-ADMIN-PRICES-SAFE.bak") -Force

# Ganti state priceDraft
$s=$s.Replace(
'const[priceDraft,setPriceDraft]=useState<any>({hvs:500,color:1500,other:1000});',
'const[priceDraft,setPriceDraft]=useState<any>({hvs:500,matte:1000,other:1000});'
)

# Ganti fallback harga
$s=$s.Replace(
'{hvs:500,color:1500,other:1000}',
'{hvs:500,matte:1000,other:1000}'
)

# Ganti fallback sinkronisasi harga
$s=$s.Replace(
'data.prices||{hvs:500,color:1500,other:1000}',
'data.prices||{hvs:500,matte:1000,other:1000}'
)

# Ganti input HVS warna menjadi Matte
$old='<label>Harga HVS warna / lembar<input type="number" value={priceDraft.color} onFocus={()=>setPriceEditing(true)} onChange={e=>setPriceDraft((p:any)=>({...p,color:Number(e.target.value)}))}/></label>'

$new='<label>Harga Matte paper / lembar<input type="number" value={priceDraft.matte} onFocus={()=>setPriceEditing(true)} onChange={e=>setPriceDraft((p:any)=>({...p,matte:Number(e.target.value)}))}/></label>'

if(-not $s.Contains($old)){
    Write-Host "INPUT HVS WARNA TIDAK DITEMUKAN"
    exit 1
}

$s=$s.Replace($old,$new)

Set-Content -LiteralPath $p -Value $s -Encoding UTF8

Write-Host "HARGA ADMIN BERHASIL DIUBAH"
Write-Host "HVS + MATTE PAPER + KERTAS LAINNYA"
$p="app\admin\page.tsx"
$s=Get-Content -LiteralPath $p -Raw

Copy-Item -LiteralPath $p `
  -Destination ($p+".BEFORE-ADMIN-PRICES-FIX.bak") `
  -Force

# ------------------------------------------------------------
# STATE PRICE DRAFT
# ------------------------------------------------------------

$s=$s.Replace(
'const[priceDraft,setPriceDraft]=useState<any>({hvs:500,color:1500,other:1000});',
'const[priceDraft,setPriceDraft]=useState<any>({hvs:500,matte:1000,other:1000});'
)

# ------------------------------------------------------------
# DEFAULT PRICE FALLBACK
# ------------------------------------------------------------

$s=$s.Replace(
'{hvs:500,color:1500,other:1000}',
'{hvs:500,matte:1000,other:1000}'
)

# ------------------------------------------------------------
# BAGIAN SINKRONISASI PRICE DRAFT
# ------------------------------------------------------------

$s=$s.Replace(
'data.prices||{hvs:500,color:1500,other:1000}',
'data.prices||{hvs:500,matte:1000,other:1000}'
)

# ------------------------------------------------------------
# GANTI BLOK INPUT HARGA
# ------------------------------------------------------------

$start=$s.IndexOf('<div className="grid three"><label>Harga HVS / lembar')

if($start -lt 0){
    Write-Host "BLOK HARGA ADMIN TIDAK DITEMUKAN"
    exit 1
}

$end=$s.IndexOf('</div><button onClick=',$start)

if($end -lt 0){
    Write-Host "AKHIR BLOK HARGA ADMIN TIDAK DITEMUKAN"
    exit 1
}

$newBlock=@'
<div className="grid three"><label>Harga HVS / lembar<input type="number" value={priceDraft.hvs} onFocus={()=>setPriceEditing(true)} onChange={e=>setPriceDraft((p:any)=>({...p,hvs:Number(e.target.value)}))}/></label><label>Harga Matte paper / lembar<input type="number" value={priceDraft.matte} onFocus={()=>setPriceEditing(true)} onChange={e=>setPriceDraft((p:any)=>({...p,matte:Number(e.target.value)}))}/></label><label>Harga kertas lainnya / lembar<input type="number" value={priceDraft.other} onFocus={()=>setPriceEditing(true)} onChange={e=>setPriceDraft((p:any)=>({...p,other:Number(e.target.value)}))}/></label></div>
'@

$s=$s.Substring(0,$start)+$newBlock+$s.Substring($end)

Set-Content -LiteralPath $p -Value $s -Encoding UTF8

Write-Host "ADMIN PRICE INPUT BERHASIL DIUBAH"
Write-Host "HVS + MATTE PAPER + KERTAS LAINNYA"
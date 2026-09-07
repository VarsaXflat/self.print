const fs = require("fs");

const file = "app/admin/page.tsx";
let s = fs.readFileSync(file, "utf8");

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

/*
 * 1. Tambahkan state priceDraft setelah state settings.
 */
if (!s.includes("priceDraft")) {
  const marker =
    /const \[settings,setSettings\]=useState<any>\([^;]+\);/;

  if (!marker.test(s)) {
    fail("STATE SETTINGS TIDAK DITEMUKAN");
  }

  s = s.replace(
    marker,
    (m) =>
      m +
      ' const[priceDraft,setPriceDraft]=useState<any>({hvs:500,color:1500,other:1000}); const[priceEditing,setPriceEditing]=useState(false); const[message,setMessage]=useState("");'
  );
}

/*
 * 2. Ubah load() supaya polling tidak menimpa
 *    harga yang sedang diketik.
 */
const loadStart = s.indexOf("const load=async()=>");
const loadEnd = s.indexOf("};", loadStart);

if (loadStart < 0 || loadEnd < 0) {
  fail("FUNCTION LOAD TIDAK DITEMUKAN");
}

const oldLoad = s.slice(loadStart, loadEnd + 2);

const newLoad =
  `const load=async()=>{
    if(!ok)return;
    const h={"x-admin-pin":pin};

    try{
      const r=await fetch("/api/admin/jobs",{headers:h,cache:"no-store"});
      if(r.ok)setJobs(await r.json());
    }catch{}

    try{
      const sr=await fetch("/api/admin/settings",{headers:h,cache:"no-store"});
      if(sr.ok){
        const data=await sr.json();
        setSettings(data);

        if(!priceEditing){
          setPriceDraft({
            hvs:Number(data.prices?.hvs ?? 500),
            color:Number(data.prices?.color ?? 1500),
            other:Number(data.prices?.other ?? 1000)
          });
        }
      }
    }catch{}

    try{
      const p=await fetch("/api/admin/printer",{headers:h,cache:"no-store"});
      if(p.ok)setPrinter(await p.json());
    }catch{}
  };`;

s = s.replace(oldLoad, newLoad);

/*
 * 3. Cari fungsi save yang sekarang ada.
 */
const saveStart = s.indexOf("async function save(");
const saveEnd = s.indexOf("}", saveStart);

if (saveStart < 0 || saveEnd < 0) {
  fail("FUNCTION SAVE TIDAK DITEMUKAN");
}

const oldSave = s.slice(saveStart, saveEnd + 1);

const newSave =
  `async function save(body:any){
    setMessage("");

    try{
      const r=await fetch("/api/admin/settings",{
        method:"POST",
        headers:{
          "Content-Type":"application/json",
          "x-admin-pin":pin
        },
        body:JSON.stringify(body)
      });

      const data=await r.json();

      if(!r.ok){
        setMessage(data.error||"Gagal menyimpan pengaturan.");
        return false;
      }

      setSettings(data);

      setPriceDraft({
        hvs:Number(data.prices?.hvs ?? 500),
        color:Number(data.prices?.color ?? 1500),
        other:Number(data.prices?.other ?? 1000)
      });

      setPriceEditing(false);
      setMessage("Pengaturan berhasil disimpan.");

      return true;
    }catch{
      setMessage("Gagal menyimpan pengaturan.");
      return false;
    }
  }`;

s = s.replace(oldSave, newSave);

/*
 * 4. Ganti tiga input harga berdasarkan label.
 */
const priceRegex =
  /<label>Harga HVS \/ lembar[\s\S]*?<\/label><label>Harga HVS warna \/ lembar[\s\S]*?<\/label><label>Harga kertas lain \/ lembar[\s\S]*?<\/label>/;

if (!priceRegex.test(s)) {
  fail("BLOK INPUT HARGA TIDAK DITEMUKAN");
}

const newPriceInputs =
  `<label>Harga HVS / lembar<input type="number" value={priceDraft.hvs} onFocus={()=>setPriceEditing(true)} onChange={e=>setPriceDraft((p:any)=>({...p,hvs:Number(e.target.value)}))}/></label><label>Harga HVS warna / lembar<input type="number" value={priceDraft.color} onFocus={()=>setPriceEditing(true)} onChange={e=>setPriceDraft((p:any)=>({...p,color:Number(e.target.value)}))}/></label><label>Harga kertas lain / lembar<input type="number" value={priceDraft.other} onFocus={()=>setPriceEditing(true)} onChange={e=>setPriceDraft((p:any)=>({...p,other:Number(e.target.value)}))}/></label>`;

s = s.replace(priceRegex, newPriceInputs);

/*
 * 5. Tombol Simpan tarif harus menggunakan draft,
 *    bukan settings yang sedang dipolling.
 */
const saveButtonRegex =
  /<button onClick=\{\(\)=>save\(\{prices:settings\.prices\}\)\}>Simpan tarif<\/button>/;

if (!saveButtonRegex.test(s)) {
  fail("TOMBOL SIMPAN TARIF TIDAK DITEMUKAN");
}

s = s.replace(
  saveButtonRegex,
  `<button onClick={()=>save({prices:priceDraft})}>Simpan tarif</button>{message&&<div className="message">{message}</div>}`
);

fs.writeFileSync(file, s, "utf8");

console.log("ADMIN PRICE DRAFT PATCHED");
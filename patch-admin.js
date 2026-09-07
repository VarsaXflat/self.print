const fs = require("fs");

const p = "app/admin/page.tsx";
const s = fs.readFileSync(p, "utf8");

const start = s.indexOf('  <div className="jobs"><h2>Antrean konsumen</h2>');
const end = s.indexOf("\n  {reprint&&", start);

if (start < 0 || end < 0) {
  throw new Error("BLOK JOB TIDAK DITEMUKAN");
}

const block = `  <div className="jobs"><h2>Antrean konsumen</h2>{jobs.map(j=>
<div className="job" key={j.id}>
<div>
<strong>#{j.id}</strong>
<div>{j.original_name}</div>

<div className="job-settings">
<span>Halaman dokumen: <b>{j.detected_pages||1}</b></span>
<span>Halaman dicetak: <b>{j.pages||"all"}</b></span>
<span>Halaman dipilih: <b>{j.selected_pages||j.pages||"all"}</b></span>
<span>Jumlah copy: <b>{j.copies||1}</b></span>
<span>Total lembar: <b>{j.total_sheets||0}</b></span>
<span>Kertas: <b>{mediaLabel(j.media)}</b></span>
<span>Ukuran: <b>{j.size||"-"}</b></span>
<span>Warna: <b>{j.color||"-"}</b></span>
<span>Laminating: <b>{j.laminating?"Ya":"Tidak"}</b></span>
<span>Format asli: <b>{j.native_settings===undefined?"-":(j.native_settings?"Ya":"Tidak")}</b></span>
<span>Harga/lembar: <b>{money(j.price_per_sheet)}</b></span>
<span>Biaya laminating/lembar: <b>{money(j.laminating_price_per_sheet)}</b></span>
<span>Total harga: <b>{money(j.total_price)}</b></span>
</div>

{j.note&&<div className="note">Note: {j.note}</div>}
</div>

<div className="job-right">
<span className={\`status \${j.status}\`}>{j.status}</span>
{j.paper_alert_pending&&!j.paper_verified&&
<button onClick={()=>verify(j.id)}>Verifikasi kertas</button>}
<button onClick={()=>{setReprint(j);setPages(j.pages||"all")}}>Cetak ulang</button>
<button onClick={()=>setChatJob(j.id)}>Chat</button>
{["queued","claimed"].includes(j.status)&&
<button onClick={()=>cancel(j.id)}>Batal</button>}
</div>

</div>
)}</div>`;

const result = s.slice(0, start) + block + s.slice(end);

fs.writeFileSync(p, result, "utf8");

console.log("ADMIN SEMUA SETTING KONSUMEN OK");
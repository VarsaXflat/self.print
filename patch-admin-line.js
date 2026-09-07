const fs = require("fs");

const p = "app/admin/page.tsx";
const lines = fs.readFileSync(p, "utf8").split(/\r?\n/);

if (lines.length < 136) {
  throw new Error("FILE PAGE.TSX TERLALU PENDEK");
}

const oldLine = lines[135];

if (!oldLine.includes("jobs.map")) {
  throw new Error("BARIS 136 BUKAN BLOK JOB - STOP");
}

const q = String.fromCharCode(34);

const line =
'  <div className=' + q + 'jobs' + q + '>' +
'<h2>Antrean konsumen</h2>' +
'{jobs.map(j=><div className=' + q + 'job' + q + ' key={j.id}>' +
'<div>' +
'<strong>#{j.id}</strong>' +
'<div>{j.original_name}</div>' +
'<div className=' + q + 'job-settings' + q + '>' +
'<span>Halaman dokumen: <b>{j.detected_pages||1}</b></span>' +
'<span>Halaman dicetak: <b>{j.pages||' + q + 'all' + q + '}</b></span>' +
'<span>Halaman dipilih: <b>{j.selected_pages||j.pages||' + q + 'all' + q + '}</b></span>' +
'<span>Jumlah copy: <b>{j.copies||1}</b></span>' +
'<span>Total lembar: <b>{j.total_sheets||0}</b></span>' +
'<span>Kertas: <b>{mediaLabel(j.media)}</b></span>' +
'<span>Ukuran: <b>{j.size||' + q + '-' + q + '}</b></span>' +
'<span>Warna: <b>{j.color||' + q + '-' + q + '}</b></span>' +
'<span>Laminating: <b>{j.laminating?' + q + 'Ya' + q + ':' + q + 'Tidak' + q + '}</b></span>' +
'<span>Format asli: <b>{j.native_settings===undefined?' + q + '-' + q + ':(j.native_settings?' + q + 'Ya' + q + ':' + q + 'Tidak' + q + ')}</b></span>' +
'<span>Harga/lembar: <b>{money(j.price_per_sheet)}</b></span>' +
'<span>Biaya laminating/lembar: <b>{money(j.laminating_price_per_sheet)}</b></span>' +
'<span>Total harga: <b>{money(j.total_price)}</b></span>' +
'</div>' +
'{j.note&&<div className=' + q + 'note' + q + '>Note: {j.note}</div>}' +
'</div>' +
'<div className=' + q + 'job-right' + q + '>' +
'<span className={`status ${j.status}`}>{j.status}</span>' +
'{j.paper_alert_pending&&!j.paper_verified&&<button onClick={()=>verify(j.id)}>Verifikasi kertas</button>}' +
'<button onClick={()=>{setReprint(j);setPages(j.pages||' + q + 'all' + q + ')}}>Cetak ulang</button>' +
'<button onClick={()=>setChatJob(j.id)}>Chat</button>' +
'{[' + q + 'queued' + q + ',' + q + 'claimed' + q + '].includes(j.status)&&<button onClick={()=>cancel(j.id)}>Batal</button>}' +
'</div>' +
'</div>)}' +
'</div>';

lines[135] = line;

fs.writeFileSync(p, lines.join("\n"), "utf8");

console.log("ADMIN SEMUA SETTING KONSUMEN OK");
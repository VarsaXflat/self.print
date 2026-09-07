const fs=require("fs");

const p="app/page.tsx";
let s=fs.readFileSync(p,"utf8");

if(s.includes('value="custom"')){
  throw new Error("CUSTOM SIZE SUDAH ADA - STOP");
}

const old =
'<label>Ukuran<select value={size} onChange={e=>setSize(e.target.value)}><option value="A4">A4</option><option value="F4">F4</option></select><small>Ukuran kertas yang tersedia: A4 atau F4.</small></label>';

const neu =
'<label>Ukuran<select value={size} onChange={e=>setSize(e.target.value)}><option value="A4">A4</option><option value="F4">F4</option><option value="custom">Custom</option></select><small>{size==="custom"?"Ukuran custom harus dijelaskan pada Note / Catatan. Admin akan memprosesnya secara manual.":"Ukuran kertas yang tersedia: A4, F4, atau Custom."}</small></label>';

if(!s.includes(old)){
  throw new Error("BLOK UKURAN TIDAK DITEMUKAN - STOP");
}

s=s.replace(old,neu);

const oldNote =
'<label>Note / Catatan<textarea value={note} onChange={e=>setNote(e.target.value)} placeholder="Contoh: tolong staples 2 lembar..."/></label>';

const neuNote =
'<label>Note / Catatan{size==="custom"&&<small className="warning">Untuk ukuran Custom, wajib jelaskan kebutuhan ukuran pada catatan.</small>}<textarea value={note} onChange={e=>setNote(e.target.value)} placeholder={size==="custom"?"Contoh: ukuran 20 x 30 cm, portrait, potong sesuai ukuran...":"Contoh: tolong staples 2 lembar..."}/></label>';

if(!s.includes(oldNote)){
  throw new Error("BLOK NOTE TIDAK DITEMUKAN - STOP");
}

s=s.replace(oldNote,neuNote);

const oldSubmit =
'if(!file){setMessage("Silakan pilih file.");return}if(countingPages||detectedPages===null){setMessage("Tunggu sampai jumlah halaman selesai dihitung.");return}';

const neuSubmit =
'if(!file){setMessage("Silakan pilih file.");return}if(size==="custom"&&!note.trim()){setMessage("Untuk ukuran Custom, jelaskan kebutuhan ukuran pada Note / Catatan.");return}if(countingPages||detectedPages===null){setMessage("Tunggu sampai jumlah halaman selesai dihitung.");return}';

if(!s.includes(oldSubmit)){
  throw new Error("VALIDASI SUBMIT TIDAK DITEMUKAN - STOP");
}

s=s.replace(oldSubmit,neuSubmit);

fs.writeFileSync(p,s,"utf8");

console.log("CUSTOM SIZE UI OK");
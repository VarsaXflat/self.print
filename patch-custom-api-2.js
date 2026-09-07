const fs=require("fs");

const p="app/api/jobs/route.ts";
let s=fs.readFileSync(p,"utf8");

if(s.includes("custom_size")){
  throw new Error("CUSTOM SIZE SUDAH ADA - STOP");
}

/* 1. Ambil size dan validasi Custom */
const oldNote =
'  const note = String(form.get("note") || "").trim();';

const newNote =
'  const note = String(form.get("note") || "").trim();\n' +
'  const customSize = size === "custom";\n' +
'  if (customSize && !note) {\n' +
'    return NextResponse.json({ error: "Ukuran Custom wajib dijelaskan pada Note / Catatan." }, { status: 400 });\n' +
'  }';

if(!s.includes(oldNote)){
  throw new Error("BLOK NOTE API TIDAK DITEMUKAN - STOP");
}

s=s.replace(oldNote,newNote);

/* 2. Custom tidak memakai tarif otomatis */
const priceStart=s.indexOf('  const pricePerSheet = Math.max(');

if(priceStart<0){
  throw new Error("PRICE PER SHEET TIDAK DITEMUKAN - STOP");
}

const priceEnd=s.indexOf('  const laminatingPricePerSheet',priceStart);

if(priceEnd<0){
  throw new Error("AKHIR BLOK HARGA TIDAK DITEMUKAN - STOP");
}

const oldPriceBlock=s.slice(priceStart,priceEnd);

const newPriceBlock=
'  const pricePerSheet = customSize ? 0 : Math.max(\n' +
'    0,\n' +
'    Number(\n' +
'      media === "hvs"\n' +
'        ? (color === "color" ? s.prices?.color : s.prices?.hvs)\n' +
'        : s.prices?.other\n' +
'    ) || 0\n' +
'  );\n\n';

s=s.slice(0,priceStart)+newPriceBlock+s.slice(priceEnd);

/* 3. Tandai job sebagai manual */
const oldJob =
'    size,\n    pages,';

const newJob =
'    size,\n' +
'    custom_size: customSize,\n' +
'    manual_processing: customSize,\n' +
'    pages,';

if(!s.includes(oldJob)){
  throw new Error("BLOK SIZE JOB TIDAK DITEMUKAN - STOP");
}

s=s.replace(oldJob,newJob);

/* 4. Status awal Custom */
const oldStatus =
'    status_detail: "Menunggu antrean",';

const newStatus =
'    status_detail: customSize ? "Menunggu proses manual oleh admin" : "Menunggu antrean",';

if(!s.includes(oldStatus)){
  throw new Error("STATUS DETAIL TIDAK DITEMUKAN - STOP");
}

s=s.replace(oldStatus,newStatus);

fs.writeFileSync(p,s,"utf8");

console.log("CUSTOM SIZE API PATCH 2 OK");
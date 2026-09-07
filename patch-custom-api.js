const fs=require("fs");

const p="app/api/jobs/route.ts";
let s=fs.readFileSync(p,"utf8");

if(s.includes("manual_processing")){
  throw new Error("MANUAL PROCESSING SUDAH ADA - STOP");
}

const old =
'  const note = String(form.get("note") || "").trim();';

const neu =
'  const note = String(form.get("note") || "").trim();\n' +
'  const customSize = size === "custom";\n' +
'  if (customSize && !note) {\n' +
'    return NextResponse.json({ error: "Ukuran Custom wajib dijelaskan pada Note / Catatan." }, { status: 400 });\n' +
'  }';

if(!s.includes(old)){
  throw new Error("BLOK NOTE API TIDAK DITEMUKAN - STOP");
}

s=s.replace(old,neu);

const oldPrice =
'  const pricePerSheet = Math.max(\n    0,\n    Number(';

const neuPrice =
'  const pricePerSheet = customSize ? 0 : Math.max(\n    0,\n    Number(';

if(!s.includes(oldPrice)){
  throw new Error("BLOK HARGA TIDAK DITEMUKAN - STOP");
}

s=s.replace(oldPrice,neuPrice);

const oldJob =
'    size,\n    pages,';

const neuJob =
'    size,\n' +
'    custom_size: customSize,\n' +
'    manual_processing: customSize,\n' +
'    pages,';

if(!s.includes(oldJob)){
  throw new Error("BLOK SIZE JOB TIDAK DITEMUKAN - STOP");
}

s=s.replace(oldJob,neuJob);

const oldStatus =
'    status_detail: "Menunggu antrean",';

const neuStatus =
'    status_detail: customSize ? "Menunggu proses manual oleh admin" : "Menunggu antrean",';

if(!s.includes(oldStatus)){
  throw new Error("STATUS DETAIL TIDAK DITEMUKAN - STOP");
}

s=s.replace(oldStatus,neuStatus);

fs.writeFileSync(p,s,"utf8");

console.log("CUSTOM SIZE API OK");
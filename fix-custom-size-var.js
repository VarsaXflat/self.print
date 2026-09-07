const fs=require("fs");

const p="app/api/jobs/route.ts";
let s=fs.readFileSync(p,"utf8");

if(s.includes("const customSize")){
  throw new Error("CUSTOM SIZE VARIABLE SUDAH ADA - STOP");
}

const marker='  const note = String(form.get("note") || "").trim();';

if(!s.includes(marker)){
  throw new Error("NOTE MARKER TIDAK DITEMUKAN - STOP");
}

const replacement=
marker+"\n"+
'  const customSize = size === "custom";'+"\n"+
'  if (customSize && !note) {'+"\n"+
'    return NextResponse.json({ error: "Ukuran Custom wajib dijelaskan pada Note / Catatan." }, { status: 400 });'+"\n"+
'  }';

s=s.replace(marker,replacement);

fs.writeFileSync(p,s,"utf8");

console.log("CUSTOM SIZE VARIABLE OK");
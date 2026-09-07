const fs=require("fs");

const p="app/api/jobs/route.ts";
let s=fs.readFileSync(p,"utf8");

if(s.includes("custom_size")){
  throw new Error("CUSTOM SIZE SUDAH ADA - STOP");
}

/* Tambahkan flag custom setelah property size */
const marker="     size,";
const pos=s.indexOf(marker);

if(pos<0){
  throw new Error("BARIS SIZE TIDAK DITEMUKAN - STOP");
}

s=s.slice(0,pos)+
"     size,\n"+
"     custom_size: customSize,\n"+
"     manual_processing: customSize,"+
s.slice(pos+marker.length);

/* Ubah status detail */
const oldStatus='     status_detail: "Menunggu antrean",';

const newStatus='     status_detail: customSize ? "Menunggu proses manual oleh admin" : "Menunggu antrean",';

if(!s.includes(oldStatus)){
  throw new Error("STATUS DETAIL TIDAK DITEMUKAN - STOP");
}

s=s.replace(oldStatus,newStatus);

fs.writeFileSync(p,s,"utf8");

console.log("CUSTOM SIZE API PATCH 4 OK");
const fs=require("fs");

const p="app/api/jobs/route.ts";
let s=fs.readFileSync(p,"utf8");

if(s.includes("custom_size")){
  throw new Error("CUSTOM SIZE SUDAH ADA - STOP");
}

/* Property size pada object job */
const marker="\r\n     size,\r\n";
const pos=s.indexOf(marker);

if(pos<0){
  throw new Error("PROPERTY SIZE PADA JOB TIDAK DITEMUKAN - STOP");
}

s=s.slice(0,pos)+
"\r\n     size,\r\n"+
"     custom_size: customSize,\r\n"+
"     manual_processing: customSize,"+
s.slice(pos+marker.length);

/* Status Custom menjadi manual */
const oldStatus='     status_detail: "Menunggu antrean",';

const newStatus='     status_detail: customSize ? "Menunggu proses manual oleh admin" : "Menunggu antrean",';

if(!s.includes(oldStatus)){
  throw new Error("STATUS DETAIL TIDAK DITEMUKAN - STOP");
}

s=s.replace(oldStatus,newStatus);

fs.writeFileSync(p,s,"utf8");

console.log("CUSTOM SIZE API PATCH 5 OK");
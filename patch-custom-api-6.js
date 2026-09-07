const fs=require("fs");

const p="app/api/jobs/route.ts";
let s=fs.readFileSync(p,"utf8");

if(s.includes("custom_size")){
  throw new Error("CUSTOM SIZE SUDAH ADA - STOP");
}

const jobStart=s.indexOf("const job = {");

if(jobStart<0){
  throw new Error("OBJECT JOB TIDAK DITEMUKAN - STOP");
}

const sizePos=s.indexOf("size,",jobStart);

if(sizePos<0){
  throw new Error("PROPERTY SIZE DALAM JOB TIDAK DITEMUKAN - STOP");
}

const insertPos=sizePos+"size,".length;

s=s.slice(0,insertPos)+
"\n    custom_size: customSize,"+
"\n    manual_processing: customSize,"+
s.slice(insertPos);

const statusMarker='status_detail: "Menunggu antrean",';

const statusPos=s.indexOf(statusMarker,jobStart);

if(statusPos<0){
  throw new Error("STATUS DETAIL TIDAK DITEMUKAN - STOP");
}

const statusEnd=statusPos+statusMarker.length;

s=s.slice(0,statusPos)+
'status_detail: customSize ? "Menunggu proses manual oleh admin" : "Menunggu antrean",'+
s.slice(statusEnd);

fs.writeFileSync(p,s,"utf8");

console.log("CUSTOM SIZE API PATCH 6 OK");
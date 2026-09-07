const fs=require("fs");

const p="app/api/jobs/route.ts";
let s=fs.readFileSync(p,"utf8");

if(s.includes("custom_size")){
  throw new Error("CUSTOM SIZE SUDAH ADA - STOP");
}

const oldJob =
`    size,
    pages,`;

const newJob =
`    size,
    custom_size: customSize,
    manual_processing: customSize,
    pages,`;

if(!s.includes(oldJob)){
  throw new Error("BLOK SIZE JOB TIDAK DITEMUKAN - STOP");
}

s=s.replace(oldJob,newJob);

const oldStatus =
`    status_detail: "Menunggu antrean",`;

const newStatus =
`    status_detail: customSize ? "Menunggu proses manual oleh admin" : "Menunggu antrean",`;

if(!s.includes(oldStatus)){
  throw new Error("STATUS DETAIL TIDAK DITEMUKAN - STOP");
}

s=s.replace(oldStatus,newStatus);

fs.writeFileSync(p,s,"utf8");

console.log("CUSTOM SIZE API PATCH 3 OK");
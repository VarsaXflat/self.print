const fs=require("fs");

const p="app/page.tsx";
let s=fs.readFileSync(p,"utf8");

const start=s.indexOf(
'    <button type="button" className="queue-check-button"'
);

const end=s.indexOf(
'    {!job?<form onSubmit={submit}>',
start
);

if(start<0 || end<0){
  throw new Error("BLOK CEK ANTREAN TIDAK DITEMUKAN - STOP");
}

const replacement=
'    <a href="/queue" className="queue-check-button">CEK ANTREAN CETAK</a>\n\n';

s=s.slice(0,start)+replacement+s.slice(end);

fs.writeFileSync(p,s,"utf8");

console.log("ANTREAN DIPINDAHKAN KE /QUEUE OK");
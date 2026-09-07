const fs=require("fs");

const p="app/page.tsx";
let s=fs.readFileSync(p,"utf8");

const start=s.indexOf('      <div className="queue-check">');

if(start<0)throw new Error("BLOK QUEUE-CHECK LAMA TIDAK DITEMUKAN");

const end=s.indexOf('      </div>',start);

if(end<0)throw new Error("AKHIR BLOK QUEUE-CHECK TIDAK DITEMUKAN");

s=s.slice(0,start)+s.slice(end+'      </div>'.length);

fs.writeFileSync(p,s,"utf8");

console.log("QUEUE LOOKUP LAMA DIHAPUS");
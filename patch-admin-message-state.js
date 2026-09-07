const fs = require("fs");

const p = "app/admin/page.tsx";
let s = fs.readFileSync(p, "utf8");

const old =
`const[pin,setPin]=useState("");const[ok,setOk]=useState(false);`;

const neu =
`const[pin,setPin]=useState("");const[ok,setOk]=useState(false);const[message,setMessage]=useState("");`;

if (!s.includes(old)) {
  console.error("STATE PIN/OK TIDAK DITEMUKAN");
  process.exit(1);
}

s = s.replace(old, neu);

fs.writeFileSync(p, s, "utf8");

console.log("ADMIN MESSAGE STATE PATCHED");
import { NextResponse } from "next/server";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
const dir=path.join(process.cwd(),"data","chats");
async function load(id:string){try{return JSON.parse(await readFile(path.join(dir,`${id}.json`),"utf8"));}catch{return {messages:[]};}}
export async function GET(req:Request){const id=new URL(req.url).searchParams.get("job")||"";return NextResponse.json(await load(id));}
export async function POST(req:Request){const b=await req.json();const id=String(b.job||"");if(!id||!String(b.message||"").trim())return NextResponse.json({error:"Pesan wajib diisi."},{status:400});await mkdir(dir,{recursive:true});const c=await load(id);c.messages.push({from:b.from==="admin"?"admin":"consumer",message:String(b.message).trim(),at:new Date().toISOString()});await writeFile(path.join(dir,`${id}.json`),JSON.stringify(c,null,2));return NextResponse.json(c);}

import { NextResponse } from "next/server";
import { readdir, readFile } from "fs/promises";
import path from "path";
import { adminOk } from "../_util";
export async function GET(req:Request){if(!await adminOk(req))return NextResponse.json({error:"Unauthorized"},{status:401});const dir=path.join(process.cwd(),"data","jobs");const names=await readdir(dir).catch(()=>[]);const jobs=[];for(const n of names.filter(x=>x.endsWith(".json"))){try{jobs.push(JSON.parse(await readFile(path.join(dir,n),"utf8")))}catch{}}jobs.sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));return NextResponse.json(jobs)}

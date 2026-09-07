import {NextResponse} from "next/server";
import {readFile} from "fs/promises";
import {authorized,filePath,jobPath} from "../../_util";
export async function GET(req:Request,{params}:{params:{id:string}}){if(!authorized(req))return NextResponse.json({error:"Unauthorized"},{status:401});try{const j=JSON.parse(await readFile(jobPath(params.id),"utf8"));const b=await readFile(filePath(j.filename));return new NextResponse(b,{headers:{"Content-Type":"application/octet-stream"}})}catch{return NextResponse.json({error:"File tidak ditemukan"},{status:404})}}

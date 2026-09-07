import { NextResponse } from "next/server";
import { adminOk, settingsPath } from "../_util";
import { readFile, writeFile } from "fs/promises";
export async function POST(req: Request) {
  if (!await adminOk(req)) return NextResponse.json({error:"Unauthorized"},{status:401});
  const body = await req.json(); let s; try { s=JSON.parse(await readFile(settingsPath(),"utf8")); } catch { s={maintenance:false,defaultPaper:"A4",defaultMedia:"hvs",prices:{hvs:500,color:1000,other:1000},printer:{name:"",paperSizes:[]}}; }
  s.maintenance=Boolean(body.maintenance); await writeFile(settingsPath(),JSON.stringify(s,null,2)); return NextResponse.json(s);
}

import { NextResponse } from "next/server";
import { adminOk, settingsPath } from "../_util";
import { readFile } from "fs/promises";
export async function GET(req: Request) { if(!await adminOk(req)) return NextResponse.json({error:"Unauthorized"},{status:401}); try { const s=JSON.parse(await readFile(settingsPath(),"utf8")); return NextResponse.json(s.printer||{name:"",paperSizes:[]}); } catch { return NextResponse.json({name:"",paperSizes:[]}); } }

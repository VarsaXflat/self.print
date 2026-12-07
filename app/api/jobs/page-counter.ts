import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { mkdir, rm, readFile, writeFile, mkdtemp } from 'fs/promises';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

function countPdfPages(buffer: Buffer): number {
  const text = buffer.toString('latin1');
  const countRegex = /\/Type\s*\/Pages\b[\s\S]{0,1000}?\/Count\s+(\d+)/g;
  let match: RegExpExecArray | null;
  let maxCount = 0;
  while ((match = countRegex.exec(text)) !== null) {
    const count = Number(match[1]);
    if (Number.isFinite(count) && count > maxCount) maxCount = count;
  }
  if (maxCount > 0) return maxCount;

  const pageRegex = /\/Type\s*\/Page\b/g;
  let pageObjects = 0;
  while (pageRegex.exec(text) !== null) pageObjects++;
  if (pageObjects > 0) return pageObjects;

  throw new Error('Jumlah halaman PDF tidak dapat dibaca.');
}

async function convertOfficeToPdf(buffer: Buffer, extension: string): Promise<Buffer> {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'printstand-'));
  const inputPath = path.join(tempRoot, crypto.randomUUID() + extension);
  const outputDir = path.join(tempRoot, 'out');
  const profileDir = path.join(tempRoot, 'profile');
  await mkdir(outputDir, { recursive: true });
  await mkdir(profileDir, { recursive: true });
  await writeFile(inputPath, buffer);
  const soffice = 'C:\\Program Files\\LibreOffice\\program\\soffice.com';
  const profileUrl = 'file:///' + profileDir.replace(/\\/g, '/');
  try {
    await execFileAsync(soffice, ['-env:UserInstallation=' + profileUrl, '--headless', '--convert-to', 'pdf:writer_pdf_Export', '--outdir', outputDir, inputPath], { windowsHide: true, timeout: 120000, maxBuffer: 4 * 1024 * 1024 });
    const pdfName = path.basename(inputPath, extension) + '.pdf';
    return await readFile(path.join(outputDir, pdfName));
  } finally {
    await rm(tempRoot, { recursive: true, force: true }).catch(() => {});
  }
}

export async function detectPageCount(buffer: Buffer, extension: string): Promise<number> {
  if (extension === ".pdf") return Math.max(1, countPdfPages(buffer));
  if (extension === ".txt") {
    const text = buffer.toString("utf8");
    return Math.max(1, Math.ceil(text.split(/\r?\n/).length / 55));
  }
  if (extension === ".docx" || extension === ".pptx" || extension === ".xlsx") {
    const JSZip=require("jszip");
    const zip=await JSZip.loadAsync(buffer);
    const names=Object.keys(zip.files);
    if (extension === ".pptx") {
      const slides=names.filter((x:string)=>x.startsWith("ppt/slides/slide")&&x.endsWith(".xml")).length;
      return Math.max(1,slides);
    }
    if (extension === ".xlsx") {
      const sheets=names.filter((x:string)=>x.startsWith("xl/worksheets/sheet")&&x.endsWith(".xml")).length;
      return Math.max(1,sheets);
    }
    const doc=zip.file("word/document.xml");
    if (!doc) return 1;
    const text=await doc.async("text");
    const breaks=(text.match(/lastRenderedPageBreak/g)||[]).length;
    return Math.max(1,breaks+1);
  }
  if (extension === ".doc" || extension === ".xls" || extension === ".ppt") {
    const pdfBuffer=await convertOfficeToPdf(buffer,extension);
    return Math.max(1,countPdfPages(pdfBuffer));
  }
  return 1;
}

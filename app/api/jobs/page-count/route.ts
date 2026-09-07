import { NextResponse } from 'next/server';
import { detectPageCount } from '../page-counter';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'File tidak ditemukan.' }, { status: 400 });
    }

    if (file.size <= 0) {
      return NextResponse.json({ error: 'File kosong.' }, { status: 400 });
    }

    if (file.size > 50 * 1024 * 1024) {
      return NextResponse.json({ error: 'Ukuran file maksimal 50 MB.' }, { status: 400 });
    }

    const extension = '.' + (file.name.split('.').pop()?.toLowerCase() || '');
    const supported = new Set(['.pdf','.doc','.docx','.xls','.xlsx','.ppt','.pptx','.txt']);

    if (!supported.has(extension)) {
      return NextResponse.json({ detected_pages: 1 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const detectedPages = await detectPageCount(buffer, extension);

    return NextResponse.json({ detected_pages: Math.max(1, detectedPages) });
  } catch (error) {
    console.error('PAGE COUNT ERROR:', error);
    return NextResponse.json({ error: 'Jumlah halaman tidak dapat dihitung.' }, { status: 500 });
  }
}

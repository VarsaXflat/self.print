"use client";

import * as React from "react";
import { Eye, ExternalLink, FileText } from "lucide-react";

type FilePreviewProps = {
  file: File | null;
  color: string;
  orientation: string;
  size: string;
  pagesCount?: number;
};

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function FilePreview({
  file,
  color,
  orientation,
  size,
  pagesCount,
}: FilePreviewProps) {
  const [objectUrl, setObjectUrl] = React.useState<string>("");
  const [textContent, setTextContent] = React.useState<string>("");
  const [htmlContent, setHtmlContent] = React.useState<string>("");
  const [loading, setLoading] = React.useState(false);
  const [previewNote, setPreviewNote] = React.useState("");

  const ext = React.useMemo(() => {
    if (!file) return "";
    return "." + (file.name.split(".").pop() || "").toLowerCase();
  }, [file]);

  React.useEffect(() => {
    setTextContent("");
    setHtmlContent("");
    setPreviewNote("");

    if (!file) {
      setObjectUrl("");
      return;
    }

    let cancelled = false;
    const url = URL.createObjectURL(file);
    setObjectUrl(url);

    const loadRichPreview = async () => {
      if (ext === ".txt") {
        setLoading(true);
        try {
          const text = await file.text();
          if (!cancelled) {
            setTextContent(text.slice(0, 12000));
          }
        } catch {
          if (!cancelled) setPreviewNote("Gagal memuat isi teks.");
        } finally {
          if (!cancelled) setLoading(false);
        }
        return;
      }

      if (ext === ".docx") {
        setLoading(true);
        try {
          const mammoth = await import("mammoth");
          const buf = await file.arrayBuffer();
          const res = await mammoth.convertToHtml({ arrayBuffer: buf });
          if (!cancelled) {
            setHtmlContent(res.value || "<p>(Dokumen kosong)</p>");
          }
        } catch {
          if (!cancelled) {
            setPreviewNote(
              "Preview dokumen Word tidak dapat dirender di browser, tetapi file tetap siap dicetak."
            );
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
        return;
      }

      if (ext === ".xlsx" || ext === ".xls") {
        setLoading(true);
        try {
          const XLSX = await import("xlsx");
          const buf = await file.arrayBuffer();
          const wb = XLSX.read(buf, { type: "array" });
          const firstSheet = wb.SheetNames[0];
          const html = firstSheet
            ? XLSX.utils.sheet_to_html(wb.Sheets[firstSheet])
            : "<p>(Sheet kosong)</p>";
          if (!cancelled) {
            setHtmlContent(html);
          }
        } catch {
          if (!cancelled) {
            setPreviewNote(
              "Preview Excel tidak dapat dirender di browser, tetapi file tetap siap dicetak."
            );
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
        return;
      }
    };

    loadRichPreview();

    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [file, ext]);

  if (!file) return null;

  const isImage =
    [".jpg", ".jpeg", ".png", ".webp"].includes(ext) ||
    file.type.startsWith("image/");
  const isPdf = ext === ".pdf" || file.type === "application/pdf";
  const isBw = color === "bw";

  return (
    <div className="mt-4 rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Eye className="h-4 w-4 shrink-0 text-[var(--brand-deep)]" />
          <span className="truncate text-xs font-semibold">
            Preview: {file.name}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="rounded-md border border-border bg-background px-2 py-0.5">
            {formatBytes(file.size)}
          </span>
          {pagesCount ? (
            <span className="rounded-md border border-border bg-background px-2 py-0.5">
              {pagesCount} hal
            </span>
          ) : null}
          <span className="rounded-md border border-border bg-background px-2 py-0.5">
            {size} · {orientation === "landscape" ? "Landscape" : "Portrait"} ·{" "}
            {isBw ? "Hitam Putih" : "Warna"}
          </span>
          {isPdf && objectUrl && (
            <a
              href={objectUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 font-medium text-[var(--brand-deep)] hover:bg-muted"
            >
              Buka PDF
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>

      <div
        className={`overflow-hidden rounded-xl border border-border bg-muted/30 ${
          isBw ? "grayscale" : ""
        }`}
      >
        {loading ? (
          <div className="py-12 text-center text-xs text-muted-foreground">
            Memuat preview dokumen...
          </div>
        ) : isImage && objectUrl ? (
          <div className="flex items-center justify-center p-4">
            <img
              src={objectUrl}
              alt={file.name}
              className={`rounded-lg border border-border bg-white shadow-sm object-contain ${
                orientation === "landscape"
                  ? "max-h-72 w-full"
                  : "max-h-96 max-w-full"
              }`}
            />
          </div>
        ) : isPdf && objectUrl ? (
          <div className="w-full bg-white">
            <iframe
              src={`${objectUrl}#toolbar=1&navpanes=0&view=FitH`}
              title={`Preview ${file.name}`}
              className="h-[420px] w-full border-0"
            />
          </div>
        ) : ext === ".txt" ? (
          <pre className="max-h-80 overflow-auto bg-white p-4 text-left text-xs leading-relaxed text-neutral-900 whitespace-pre-wrap font-mono">
            {textContent || "(File teks kosong)"}
          </pre>
        ) : htmlContent ? (
          <div
            className="max-h-96 overflow-auto bg-white p-5 text-left text-xs leading-relaxed text-neutral-900 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-neutral-300 [&_td]:p-1.5 [&_th]:border [&_th]:border-neutral-300 [&_th]:bg-neutral-100 [&_th]:p-1.5 [&_p]:mb-2 [&_h1]:text-base [&_h1]:font-bold [&_h2]:text-sm [&_h2]:font-semibold"
            dangerouslySetInnerHTML={{ __html: htmlContent }}
          />
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center">
            <FileText className="h-9 w-9 text-muted-foreground" />
            <div className="text-sm font-medium">{file.name}</div>
            <p className="max-w-md text-xs text-muted-foreground">
              {previewNote ||
                `Preview visual langsung untuk format ${ext.toUpperCase()} tidak tersedia di browser, tetapi file sudah siap dikirim dan dicetak otomatis.`}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

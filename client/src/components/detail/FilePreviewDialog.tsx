import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  FileText,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/lib/api";
import type {
  AttachmentKind,
  ExcelPreviewResponse,
  LotAttachmentRecord,
} from "@/lib/types";
import { cn, formatBytes } from "@/lib/utils";

interface FilePreviewDialogProps {
  open: boolean;
  lotId: number | null;
  lotNo: string;
  kind: AttachmentKind;
  initialAttachmentId: number | null;
  onClose: () => void;
}

export function FilePreviewDialog({
  open,
  lotId,
  lotNo,
  kind,
  initialAttachmentId,
  onClose,
}: FilePreviewDialogProps) {
  const [files, setFiles] = useState<LotAttachmentRecord[]>([]);
  const [activeId, setActiveId] = useState<number | null>(initialAttachmentId);

  const [excelData, setExcelData] = useState<ExcelPreviewResponse | null>(null);
  const [excelLoading, setExcelLoading] = useState(false);
  const [excelError, setExcelError] = useState<string | null>(null);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);

  // Load all attachments of this kind for this Lot so the user can switch files directly inside the modal
  useEffect(() => {
    if (!open || !lotId) {
      setFiles([]);
      setActiveId(null);
      return;
    }

    setActiveId(initialAttachmentId);
    let cancelled = false;
    api
      .getLotAttachments(lotId, kind)
      .then((res) => {
        if (cancelled) return;
        setFiles(res.attachments);
        if (
          res.attachments.length > 0 &&
          (!initialAttachmentId ||
            !res.attachments.some((a) => a.id === initialAttachmentId))
        ) {
          setActiveId(res.attachments[0].id);
        }
      })
      .catch(() => {
        if (!cancelled) setFiles([]);
      });

    return () => {
      cancelled = true;
    };
  }, [open, lotId, kind, initialAttachmentId]);

  // Load Excel sheet preview whenever activeId changes for Excel files
  useEffect(() => {
    if (!open || !activeId || kind !== "excel") {
      setExcelData(null);
      setExcelError(null);
      setActiveSheetIdx(0);
      return;
    }

    let cancelled = false;
    setExcelLoading(true);
    setExcelError(null);
    api
      .getExcelAttachmentPreview(activeId)
      .then((res) => {
        if (!cancelled) {
          setExcelData(res);
          setActiveSheetIdx(0);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setExcelError(
            err instanceof Error ? err.message : "ไม่สามารถอ่านไฟล์ Excel ได้"
          );
        }
      })
      .finally(() => {
        if (!cancelled) setExcelLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, activeId, kind]);

  const activeFile = files.find((f) => f.id === activeId) ?? null;
  const activeIndex = files.findIndex((f) => f.id === activeId);
  const hasPrevFile = activeIndex > 0;
  const hasNextFile = activeIndex >= 0 && activeIndex < files.length - 1;

  const inlineUrl = activeId ? api.getAttachmentUrl(activeId, false) : "";
  const downloadUrl = activeId ? api.getAttachmentUrl(activeId, true) : "";

  const icon =
    kind === "pdf" ? (
      <FileText className="size-4 text-rose-500 shrink-0" />
    ) : kind === "html" ? (
      <FileCode2 className="size-4 text-sky-500 shrink-0" />
    ) : (
      <FileSpreadsheet className="size-4 text-emerald-500 shrink-0" />
    );

  const activeSheet = excelData?.sheets[activeSheetIdx] ?? null;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex h-[90vh] w-[94vw] max-w-6xl sm:max-w-6xl flex-col gap-3 p-5">
        <DialogHeader className="flex flex-row items-center justify-between gap-3 pr-8">
          <DialogTitle className="flex items-center gap-2 text-base font-semibold truncate">
            {icon}
            <span className="font-mono text-sm text-muted-foreground shrink-0">
              {lotNo}
            </span>
            <span className="text-muted-foreground/50">/</span>
            <span className="truncate">
              {activeFile?.original_name || "File Preview"}
            </span>
            {activeFile && (
              <span className="hidden sm:inline text-xs font-normal text-muted-foreground shrink-0">
                ({formatBytes(activeFile.file_size)})
              </span>
            )}
          </DialogTitle>

          {activeId && (
            <div className="flex items-center gap-2 shrink-0">
              {kind !== "excel" && (
                <Button variant="outline" size="sm" className="h-9 gap-1.5" asChild>
                  <a href={inlineUrl} target="_blank" rel="noreferrer">
                    <ExternalLink className="size-4" />
                    <span>แท็บใหม่</span>
                  </a>
                </Button>
              )}
              <Button variant="outline" size="sm" className="h-9 gap-1.5" asChild>
                <a href={downloadUrl}>
                  <Download className="size-4" />
                  <span>ดาวน์โหลด</span>
                </a>
              </Button>
            </div>
          )}
        </DialogHeader>

        {/* File Switcher Bar (shown whenever there are 2+ files of this kind) */}
        {files.length > 1 && (
          <div className="flex shrink-0 items-center gap-2 rounded-lg border bg-muted/30 px-2.5 py-2">
            <div className="flex items-center gap-1 shrink-0">
              <Button
                variant="outline"
                size="icon-sm"
                disabled={!hasPrevFile}
                onClick={() => hasPrevFile && setActiveId(files[activeIndex - 1].id)}
                title="ไฟล์ก่อนหน้า"
              >
                <ChevronLeft className="size-4" />
              </Button>
              <span className="px-1.5 text-xs font-medium tabular-nums text-muted-foreground">
                {activeIndex + 1} / {files.length}
              </span>
              <Button
                variant="outline"
                size="icon-sm"
                disabled={!hasNextFile}
                onClick={() => hasNextFile && setActiveId(files[activeIndex + 1].id)}
                title="ไฟล์ถัดไป"
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>

            <div className="h-5 w-px bg-border shrink-0" />

            <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
              {files.map((f) => {
                const isCurrent = f.id === activeId;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setActiveId(f.id)}
                    title={f.original_name}
                    className={cn(
                      "inline-flex max-w-[240px] items-center gap-1.5 rounded-md border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer",
                      isCurrent
                        ? "border-[#f29eb6] bg-[#FFC9D7] text-[#3b1522] shadow-xs"
                        : "border-transparent bg-background/70 text-muted-foreground hover:border-border hover:bg-background hover:text-foreground"
                    )}
                  >
                    <span className="truncate">{f.original_name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* File Viewer Body */}
        {activeId && kind !== "excel" ? (
          <div
            className={cn(
              "min-h-0 flex-1 overflow-hidden rounded-lg border",
              kind === "html" ? "bg-white" : "bg-muted/30"
            )}
          >
            <iframe
              key={activeId}
              src={inlineUrl}
              title={activeFile?.original_name || "File Preview"}
              className="h-full w-full border-0"
            />
          </div>
        ) : activeId && kind === "excel" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
            {excelLoading ? (
              <div className="flex flex-1 items-center justify-center gap-2 rounded-lg border bg-muted/20 text-sm text-muted-foreground">
                <RefreshCw className="size-4 animate-spin" />
                <span>กำลังโหลดพรีวิวไฟล์ Excel...</span>
              </div>
            ) : excelError ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-lg border bg-muted/20 p-6 text-center">
                <p className="text-sm text-muted-foreground">{excelError}</p>
                <Button size="sm" asChild>
                  <a href={downloadUrl}>
                    <Download className="mr-1.5 size-4" />
                    ดาวน์โหลดไฟล์เพื่อเปิดใน Excel
                  </a>
                </Button>
              </div>
            ) : excelData && activeSheet ? (
              <>
                {excelData.sheets.length > 1 && (
                  <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto pb-0.5">
                    <span className="text-xs text-muted-foreground shrink-0 mr-1">
                      Sheet:
                    </span>
                    {excelData.sheets.map((sh, idx) => (
                      <button
                        key={sh.name}
                        type="button"
                        onClick={() => setActiveSheetIdx(idx)}
                        className={cn(
                          "rounded-md border px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer",
                          idx === activeSheetIdx
                            ? "border-primary bg-primary text-primary-foreground"
                            : "bg-background text-muted-foreground hover:bg-accent hover:text-foreground"
                        )}
                      >
                        {sh.name} ({sh.totalRows})
                      </button>
                    ))}
                  </div>
                )}

                <div className="min-h-0 flex-1 overflow-auto rounded-lg border bg-card/30">
                  {activeSheet.rows.length === 0 ? (
                    <div className="flex h-48 items-center justify-center text-sm text-muted-foreground">
                      Sheet นี้ไม่มีข้อมูล
                    </div>
                  ) : (
                    <table className="w-full border-collapse text-xs">
                      <tbody>
                        {activeSheet.rows.map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            className={cn(
                              "border-b border-border/60",
                              rIdx === 0
                                ? "sticky top-0 z-10 bg-muted font-semibold text-foreground"
                                : "hover:bg-muted/40"
                            )}
                          >
                            <td className="border-r border-border/50 bg-muted/50 px-2.5 py-2 text-right font-mono text-[11px] text-muted-foreground select-none">
                              {rIdx + 1}
                            </td>
                            {Array.from({ length: activeSheet.colCount }).map(
                              (_, cIdx) => (
                                <td
                                  key={cIdx}
                                  className="border-r border-border/40 px-3 py-2 whitespace-nowrap max-w-[320px] truncate"
                                  title={row[cIdx] ?? ""}
                                >
                                  {row[cIdx] ?? ""}
                                </td>
                              )
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                {activeSheet.truncated && (
                  <p className="shrink-0 text-xs text-muted-foreground">
                    แสดงพรีวิว 300 แถวแรกจากทั้งหมด{" "}
                    {activeSheet.totalRows.toLocaleString()} แถว — กด{" "}
                    <strong>ดาวน์โหลด</strong> เพื่อดูทั้งหมดใน Microsoft Excel
                  </p>
                )}
              </>
            ) : null}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

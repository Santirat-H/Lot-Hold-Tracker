import { useEffect, useState } from "react";
import {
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
import type { AttachmentKind, ExcelPreviewResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

interface FilePreviewDialogProps {
  open: boolean;
  attachmentId: number | null;
  kind: AttachmentKind;
  title: string;
  onClose: () => void;
}

export function FilePreviewDialog({
  open,
  attachmentId,
  kind,
  title,
  onClose,
}: FilePreviewDialogProps) {
  const inlineUrl = attachmentId ? api.getAttachmentUrl(attachmentId, false) : "";
  const downloadUrl = attachmentId ? api.getAttachmentUrl(attachmentId, true) : "";

  const [excelData, setExcelData] = useState<ExcelPreviewResponse | null>(null);
  const [excelLoading, setExcelLoading] = useState(false);
  const [excelError, setExcelError] = useState<string | null>(null);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);

  useEffect(() => {
    if (!open || !attachmentId || kind !== "excel") {
      setExcelData(null);
      setExcelError(null);
      setActiveSheetIdx(0);
      return;
    }

    let cancelled = false;
    setExcelLoading(true);
    setExcelError(null);
    api
      .getExcelAttachmentPreview(attachmentId)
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
  }, [open, attachmentId, kind]);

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
      <DialogContent className="flex h-[88vh] w-[94vw] max-w-6xl sm:max-w-6xl flex-col gap-4 p-5">
        <DialogHeader className="flex flex-row items-center justify-between gap-3 pr-8">
          <DialogTitle className="flex items-center gap-2 text-base font-semibold truncate">
            {icon}
            <span className="truncate">{title || "File Preview"}</span>
          </DialogTitle>
          {attachmentId && (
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

        {attachmentId && kind !== "excel" ? (
          <div
            className={cn(
              "min-h-0 flex-1 overflow-hidden rounded-lg border",
              kind === "html" ? "bg-white" : "bg-muted/30"
            )}
          >
            <iframe
              src={inlineUrl}
              title={title}
              className="h-full w-full border-0"
            />
          </div>
        ) : attachmentId && kind === "excel" ? (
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
                    {excelData.sheets.map((sh, idx) => (
                      <button
                        key={sh.name}
                        type="button"
                        onClick={() => setActiveSheetIdx(idx)}
                        className={cn(
                          "rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer",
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
                    แสดงพรีวิว 300 แถวแรกจากทั้งหมด {activeSheet.totalRows.toLocaleString()} แถว — กด{" "}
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

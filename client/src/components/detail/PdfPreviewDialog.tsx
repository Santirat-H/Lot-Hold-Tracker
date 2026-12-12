import { Download, ExternalLink, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/lib/api";

interface PdfPreviewDialogProps {
  open: boolean;
  attachmentId: number | null;
  title: string;
  onClose: () => void;
}

export function PdfPreviewDialog({
  open,
  attachmentId,
  title,
  onClose,
}: PdfPreviewDialogProps) {
  const inlineUrl = attachmentId ? api.getPdfUrl(attachmentId, false) : "";
  const downloadUrl = attachmentId ? api.getPdfUrl(attachmentId, true) : "";

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex h-[88vh] w-[92vw] max-w-5xl sm:max-w-5xl flex-col gap-3 p-4">
        <DialogHeader className="flex flex-row items-center justify-between gap-2 pr-8">
          <DialogTitle className="flex items-center gap-2 text-sm font-semibold truncate">
            <FileText className="size-4 text-rose-500 shrink-0" />
            <span className="truncate">{title || "PDF Preview"}</span>
          </DialogTitle>
          {attachmentId && (
            <div className="flex items-center gap-1.5 shrink-0">
              <Button variant="outline" size="xs" asChild>
                <a href={inlineUrl} target="_blank" rel="noreferrer">
                  <ExternalLink className="size-3.5" />
                  <span>แท็บใหม่</span>
                </a>
              </Button>
              <Button variant="outline" size="xs" asChild>
                <a href={downloadUrl}>
                  <Download className="size-3.5" />
                  <span>ดาวน์โหลด</span>
                </a>
              </Button>
            </div>
          )}
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-hidden rounded-md border bg-muted/40">
          {attachmentId ? (
            <iframe
              src={inlineUrl}
              title={title}
              className="h-full w-full border-0"
            />
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

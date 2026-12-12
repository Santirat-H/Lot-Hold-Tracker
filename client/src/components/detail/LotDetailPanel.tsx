import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  FileText,
  History,
  Pencil,
  RefreshCw,
  Send,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/api";
import { getStatusColor } from "@/lib/colors";
import {
  COLUMN_GROUPS,
  type LotAttachmentRecord,
  type LotDetailResponse,
  type LotHistoryRecord,
  type StatusRecord,
} from "@/lib/types";
import { cn, copyToClipboard, formatBytes, formatDateTimeShort } from "@/lib/utils";

interface LotDetailPanelProps {
  lotId: number;
  statuses: StatusRecord[];
  latestImportDate: string | null;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onDataChanged: () => void;
  onPreviewPdf: (attachmentId: number, title: string) => void;
}

const COPYABLE_FIELDS = new Set([
  "Lot",
  "Cust_Assy_Lot",
  "Wafer_Lot_No",
  "Product_No",
  "EIR",
]);

export function LotDetailPanel({
  lotId,
  statuses,
  latestImportDate,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onClose,
  onDataChanged,
  onPreviewPdf,
}: LotDetailPanelProps) {
  const [detail, setDetail] = useState<LotDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // New history form state (paired Status + Comment)
  const [selectedStatusId, setSelectedStatusId] = useState<string>("");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Edit existing history state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editStatusId, setEditStatusId] = useState<string>("");
  const [editComment, setEditComment] = useState("");

  // PDF upload state
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [dragOverPdf, setDragOverPdf] = useState(false);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  // Collapsible excel details state
  const [detailsOpen, setDetailsOpen] = useState(true);

  const activeStatuses = statuses.filter((s) => s.is_active);

  const loadDetail = async (id: number) => {
    setLoading(true);
    try {
      const data = await api.getLotDetail(id);
      setDetail(data);
      setSelectedStatusId(
        data.lot.current_status_id ? String(data.lot.current_status_id) : ""
      );
      setComment("");
      setEditingId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "โหลดรายละเอียดไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDetail(lotId);
  }, [lotId]);

  const handleCopy = async (label: string, value: string) => {
    if (!value) return;
    const ok = await copyToClipboard(value);
    if (ok) toast.success(`คัดลอก ${label}: ${value}`);
  };

  const handleSubmitUpdate = async () => {
    if (!detail) return;
    const statusIdNum = selectedStatusId ? Number(selectedStatusId) : null;
    if (statusIdNum === null && !comment.trim()) {
      toast.warning("กรุณาเลือก Status หรือพิมพ์ Comment ก่อนบันทึก");
      return;
    }

    setSubmitting(true);
    try {
      const updated = await api.addLotHistory(detail.lot.id, {
        status_id: statusIdNum,
        comment: comment.trim(),
      });
      setDetail(updated);
      setComment("");
      toast.success("บันทึก Status & Comment ลง History แล้ว");
      onDataChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
    } finally {
      setSubmitting(false);
    }
  };

  const startEditHistory = (entry: LotHistoryRecord) => {
    setEditingId(entry.id);
    setEditStatusId(entry.status_id ? String(entry.status_id) : "");
    setEditComment(entry.comment);
  };

  const handleSaveEditHistory = async (historyId: number) => {
    if (!detail) return;
    try {
      const updated = await api.updateLotHistory(detail.lot.id, historyId, {
        status_id: editStatusId ? Number(editStatusId) : null,
        comment: editComment.trim(),
      });
      setDetail(updated);
      setSelectedStatusId(
        updated.lot.current_status_id ? String(updated.lot.current_status_id) : ""
      );
      setEditingId(null);
      toast.success("แก้ไขประวัติแล้ว");
      onDataChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "แก้ไขไม่สำเร็จ");
    }
  };

  const handleDeleteHistory = async (historyId: number) => {
    if (!detail) return;
    if (!window.confirm("ต้องการลบรายการประวัตินี้ใช่ไหม?")) return;
    try {
      const updated = await api.deleteLotHistory(detail.lot.id, historyId);
      setDetail(updated);
      setSelectedStatusId(
        updated.lot.current_status_id ? String(updated.lot.current_status_id) : ""
      );
      toast.success("ลบรายการประวัติแล้ว");
      onDataChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "ลบไม่สำเร็จ");
    }
  };

  const handlePdfUpload = async (file: File | undefined) => {
    if (!file || !detail) return;
    if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
      toast.error("กรุณาเลือกไฟล์ .pdf เท่านั้น");
      return;
    }

    setUploadingPdf(true);
    try {
      const res = await api.uploadPdf(detail.lot.id, file, true);
      setDetail({ ...detail, attachments: res.attachments });
      toast.success(`แนบไฟล์ ${file.name} เรียบร้อยแล้ว`);
      onDataChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "อัปโหลด PDF ไม่สำเร็จ");
    } finally {
      setUploadingPdf(false);
      if (pdfInputRef.current) pdfInputRef.current.value = "";
    }
  };

  const handleDeletePdf = async (att: LotAttachmentRecord) => {
    if (!detail) return;
    if (!window.confirm(`ต้องการลบไฟล์ "${att.original_name}" ใช่ไหม?`)) return;
    try {
      const res = await api.deleteAttachment(att.id);
      setDetail({ ...detail, attachments: res.attachments });
      toast.success("ลบไฟล์ PDF แล้ว");
      onDataChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "ลบไฟล์ไม่สำเร็จ");
    }
  };

  if (loading && !detail) {
    return (
      <aside className="flex w-[420px] xl:w-[460px] shrink-0 flex-col border-l bg-card/30 p-4">
        <div className="space-y-3">
          <div className="h-6 w-40 animate-pulse rounded bg-muted" />
          <div className="h-4 w-56 animate-pulse rounded bg-muted" />
          <div className="h-28 w-full animate-pulse rounded bg-muted" />
        </div>
      </aside>
    );
  }

  if (!detail) return null;

  const { lot, history, attachments } = detail;
  const primaryPdf = attachments[0] ?? null;
  const isMissingLatest =
    Boolean(latestImportDate) &&
    lot.last_seen_date < latestImportDate! &&
    !lot.status_is_closed;

  return (
    <aside className="flex w-[420px] xl:w-[470px] shrink-0 flex-col border-l bg-card/30 min-h-0">
      {/* Top sticky detail header */}
      <div className="shrink-0 border-b bg-card/70 px-4 py-3 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-base font-bold tracking-tight truncate">
                {lot.Lot}
              </span>
              <button
                type="button"
                onClick={() => handleCopy("Lot", lot.Lot)}
                className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                title="คัดลอกเลข Lot"
              >
                <Copy className="size-3.5" />
              </button>
            </div>

            {lot.Cust_Assy_Lot && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground">
                  Cust_Assy_Lot:
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy("Cust_Assy_Lot", lot.Cust_Assy_Lot)}
                  className="inline-flex items-center gap-1 rounded border bg-background px-1.5 py-0.5 font-mono text-xs font-medium hover:bg-accent transition-colors cursor-pointer"
                  title="คลิกเพื่อคัดลอกไปคุยกับลูกค้า"
                >
                  <span>{lot.Cust_Assy_Lot}</span>
                  <Copy className="size-3 text-muted-foreground" />
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <Button
              variant="outline"
              size="icon-sm"
              disabled={!hasPrev}
              onClick={onPrev}
              title="แถวก่อนหน้า"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              disabled={!hasNext}
              onClick={onNext}
              title="แถวถัดไป"
            >
              <ChevronRight className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onClose}
              title="ปิดแผงรายละเอียด"
            >
              <X className="size-4" />
            </Button>
          </div>
        </div>

        {/* Quick facts + status */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
          <StatusBadge
            name={lot.status_name}
            color={lot.status_color}
            isClosed={Boolean(lot.status_is_closed)}
          />
          {lot.Cust_Code && (
            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">
              {lot.Cust_Code}
            </span>
          )}
          {lot.Package_Code && (
            <span className="rounded bg-muted px-1.5 py-0.5 font-mono">
              {lot.Package_Code}
            </span>
          )}
          {lot.Qtyin && (
            <span className="rounded bg-muted px-1.5 py-0.5 font-mono">
              Qty: {lot.Qtyin}
            </span>
          )}
          {lot.Holdtime && (
            <span className="rounded bg-muted px-1.5 py-0.5 font-mono">
              Hold: {lot.Holdtime}
            </span>
          )}
        </div>

        {isMissingLatest && (
          <div className="flex items-center gap-2 rounded-md border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-[11px] text-sky-700 dark:text-sky-300">
            <AlertCircle className="size-3.5 shrink-0" />
            <span>
              ไม่พบ Lot นี้ในไฟล์ Excel ล่าสุด ({latestImportDate}) — อาจปลด Hold แล้ว
            </span>
          </div>
        )}
      </div>

      {/* Scrollable Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 space-y-4">
        {/* 1. Paired Status + Comment Form */}
        <section className="rounded-lg border bg-background p-3 space-y-2.5 shadow-xs">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-semibold">
              อัปเดตสถานะ & คอมเมนต์ (บันทึกเป็น History)
            </Label>
            <span className="text-[10px] text-muted-foreground">Ctrl + Enter</span>
          </div>

          <Select
            value={selectedStatusId}
            onValueChange={(v) => setSelectedStatusId(v === "__clear__" ? "" : v)}
          >
            <SelectTrigger size="sm" className="w-full text-xs">
              <SelectValue placeholder="เลือก Status..." />
            </SelectTrigger>
            <SelectContent>
              {activeStatuses.map((st) => {
                const palette = getStatusColor(st.color);
                return (
                  <SelectItem key={st.id} value={String(st.id)} className="text-xs">
                    <span className="inline-flex items-center gap-2">
                      <span className={cn("size-2 rounded-full", palette.dot)} />
                      <span>{st.name}</span>
                      {Boolean(st.is_closed) && (
                        <span className="text-[10px] text-muted-foreground">
                          (ปิดเคส)
                        </span>
                      )}
                    </span>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>

          <Textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                void handleSubmitUpdate();
              }
            }}
            placeholder="พิมพ์ Comment อัปเดตวันนี้..."
            className="min-h-[76px] resize-y text-xs"
          />

          <div className="flex justify-end">
            <Button
              size="sm"
              className="h-8 gap-1.5 text-xs"
              disabled={submitting || (!selectedStatusId && !comment.trim())}
              onClick={() => void handleSubmitUpdate()}
            >
              <Send className="size-3.5" />
              <span>{submitting ? "กำลังบันทึก..." : "บันทึกอัปเดต"}</span>
            </Button>
          </div>
        </section>

        {/* 2. PDF Attachment */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold">
              <FileText className="size-3.5 text-rose-500" />
              <span>ไฟล์ PDF แนบ</span>
            </h3>
            <input
              ref={pdfInputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => void handlePdfUpload(e.target.files?.[0])}
            />
          </div>

          {primaryPdf ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverPdf(true);
              }}
              onDragLeave={() => setDragOverPdf(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverPdf(false);
                void handlePdfUpload(e.dataTransfer.files?.[0]);
              }}
              className={cn(
                "rounded-lg border bg-background p-2.5 transition-colors",
                dragOverPdf && "border-primary bg-accent/50"
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p
                    className="truncate text-xs font-medium text-foreground"
                    title={primaryPdf.original_name}
                  >
                    {primaryPdf.original_name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {formatBytes(primaryPdf.file_size)} • อัปโหลด{" "}
                    {formatDateTimeShort(primaryPdf.uploaded_at)}
                  </p>
                </div>
              </div>
              <div className="mt-2.5 flex items-center gap-1.5">
                <Button
                  size="xs"
                  variant="default"
                  className="flex-1 gap-1"
                  onClick={() =>
                    onPreviewPdf(
                      primaryPdf.id,
                      `${lot.Lot} — ${primaryPdf.original_name}`
                    )
                  }
                >
                  <Eye className="size-3.5" />
                  <span>เปิดดู PDF</span>
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  disabled={uploadingPdf}
                  onClick={() => pdfInputRef.current?.click()}
                  title="เปลี่ยนไฟล์ PDF ใหม่"
                >
                  <RefreshCw className="size-3" />
                  <span>เปลี่ยน</span>
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  className="text-destructive hover:text-destructive"
                  onClick={() => void handleDeletePdf(primaryPdf)}
                  title="ลบไฟล์ PDF"
                >
                  <Trash2 className="size-3" />
                </Button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={uploadingPdf}
              onClick={() => pdfInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverPdf(true);
              }}
              onDragLeave={() => setDragOverPdf(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverPdf(false);
                void handlePdfUpload(e.dataTransfer.files?.[0]);
              }}
              className={cn(
                "flex w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed bg-background/60 px-3 py-4 text-center transition-colors hover:bg-accent/40 cursor-pointer",
                dragOverPdf && "border-primary bg-accent/60"
              )}
            >
              <Upload className="size-4 text-muted-foreground" />
              <span className="text-xs font-medium">
                {uploadingPdf
                  ? "กำลังอัปโหลด PDF..."
                  : "คลิกหรือลากไฟล์ PDF มาวางที่นี่"}
              </span>
              <span className="text-[11px] text-muted-foreground">
                รองรับไฟล์ .pdf (สูงสุด 50 MB)
              </span>
            </button>
          )}
        </section>

        <Separator />

        {/* 3. History Timeline (Paired Status + Comment) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold">
              <History className="size-3.5 text-muted-foreground" />
              <span>ประวัติ Status & Comment ({history.length})</span>
            </h3>
          </div>

          {history.length === 0 ? (
            <div className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
              ยังไม่มีประวัติการอัปเดต — เลือก Status และพิมพ์ Comment ด้านบนเพื่อเริ่มบันทึก
            </div>
          ) : (
            <div className="relative space-y-2.5 pl-4 before:absolute before:top-2 before:bottom-2 before:left-[5px] before:w-px before:bg-border">
              {history.map((entry, idx) => {
                const isEditing = editingId === entry.id;
                return (
                  <div
                    key={entry.id}
                    className="group relative rounded-lg border bg-background p-2.5 text-xs"
                  >
                    <span
                      className={cn(
                        "absolute -left-[15px] top-3.5 size-2.5 rounded-full border-2 border-background",
                        idx === 0 ? "bg-foreground" : "bg-muted-foreground/50"
                      )}
                    />

                    {isEditing ? (
                      <div className="space-y-2">
                        <Select
                          value={editStatusId}
                          onValueChange={setEditStatusId}
                        >
                          <SelectTrigger size="sm" className="h-7 w-full text-xs">
                            <SelectValue placeholder="เลือก Status..." />
                          </SelectTrigger>
                          <SelectContent>
                            {statuses.map((st) => {
                              const palette = getStatusColor(st.color);
                              return (
                                <SelectItem
                                  key={st.id}
                                  value={String(st.id)}
                                  className="text-xs"
                                >
                                  <span className="inline-flex items-center gap-2">
                                    <span
                                      className={cn("size-2 rounded-full", palette.dot)}
                                    />
                                    <span>{st.name}</span>
                                  </span>
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                        <Textarea
                          value={editComment}
                          onChange={(e) => setEditComment(e.target.value)}
                          className="min-h-14 text-xs"
                        />
                        <div className="flex justify-end gap-1.5">
                          <Button
                            size="xs"
                            variant="ghost"
                            onClick={() => setEditingId(null)}
                          >
                            ยกเลิก
                          </Button>
                          <Button
                            size="xs"
                            onClick={() => void handleSaveEditHistory(entry.id)}
                            className="gap-1"
                          >
                            <Check className="size-3" />
                            บันทึก
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge
                              name={entry.status_name || null}
                              color={entry.status_color}
                            />
                            {entry.holdtime_snapshot && (
                              <span className="text-[10px] font-mono text-muted-foreground">
                                Hold {entry.holdtime_snapshot}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => startEditHistory(entry)}
                              className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                              title="แก้ไข"
                            >
                              <Pencil className="size-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteHistory(entry.id)}
                              className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-destructive cursor-pointer"
                              title="ลบ"
                            >
                              <Trash2 className="size-3" />
                            </button>
                          </div>
                        </div>

                        {entry.comment && (
                          <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-foreground">
                            {entry.comment}
                          </p>
                        )}

                        <div className="mt-1.5 flex items-center gap-1 text-[10px] text-muted-foreground">
                          <Clock className="size-2.5" />
                          <span>{formatDateTimeShort(entry.created_at)}</span>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <Separator />

        {/* 4. Full 26 Excel Fields grouped into 4 cards */}
        <Collapsible open={detailsOpen} onOpenChange={setDetailsOpen}>
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="flex w-full items-center justify-between py-1 text-xs font-semibold hover:text-foreground cursor-pointer"
            >
              <span>ข้อมูลทั้งหมดจาก Excel (26 คอลัมน์)</span>
              <ChevronDown
                className={cn(
                  "size-4 text-muted-foreground transition-transform",
                  detailsOpen && "rotate-180"
                )}
              />
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2 space-y-2.5">
            {COLUMN_GROUPS.map((group) => (
              <div
                key={group.id}
                className="rounded-lg border bg-background p-2.5 space-y-1.5"
              >
                <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {group.title}
                </h4>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                  {group.columns.map((col) => {
                    const val = lot[col];
                    const isWide =
                      col === "Reason" ||
                      col === "Reason_Detail" ||
                      col === "Product_Spec" ||
                      col === "Test_Spec";
                    return (
                      <div
                        key={col}
                        className={cn("min-w-0", isWide && "col-span-2")}
                      >
                        <div className="text-[10px] text-muted-foreground">{col}</div>
                        <div className="flex items-center gap-1">
                          <span
                            className={cn(
                              "text-xs text-foreground break-words",
                              !isWide && "truncate font-mono",
                              !val && "text-muted-foreground/50"
                            )}
                            title={val || ""}
                          >
                            {val || "—"}
                          </span>
                          {val && COPYABLE_FIELDS.has(col) && (
                            <button
                              type="button"
                              onClick={() => void handleCopy(col, val)}
                              className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                              title={`คัดลอก ${col}`}
                            >
                              <Copy className="size-2.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="rounded-md bg-muted/40 px-2.5 py-2 text-[11px] text-muted-foreground flex flex-wrap justify-between gap-1">
              <span>นำเข้าครั้งแรก: {lot.first_seen_date}</span>
              <span>พบในไฟล์ล่าสุด: {lot.last_seen_date}</span>
            </div>
          </CollapsibleContent>
        </Collapsible>
      </div>
    </aside>
  );
}

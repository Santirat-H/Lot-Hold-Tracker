import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  FileText,
  FolderMinus,
  Pencil,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge } from "@/components/StatusBadge";
import { HoldTimeBadge } from "@/components/HoldTimeBadge";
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
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onDataChanged: () => void;
  onPreviewPdf: (attachmentId: number, title: string) => void;
  activeFolderName?: string | null;
  onRemoveFromFolder?: (lotId: number, lotNo: string) => void;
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
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onClose,
  onDataChanged,
  onPreviewPdf,
  activeFolderName,
  onRemoveFromFolder,
}: LotDetailPanelProps) {
  const [detail, setDetail] = useState<LotDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [selectedStatusId, setSelectedStatusId] = useState<string>("");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editStatusId, setEditStatusId] = useState<string>("");
  const [editComment, setEditComment] = useState("");

  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [dragOverPdf, setDragOverPdf] = useState(false);
  const pdfInputRef = useRef<HTMLInputElement>(null);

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
      toast.success("บันทึกเรียบร้อยแล้ว");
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
      toast.success(`แนบไฟล์ ${file.name} แล้ว`);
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
      <aside className="flex w-[460px] xl:w-[500px] shrink-0 flex-col rounded-xl border bg-card/40 p-6">
        <div className="space-y-4">
          <div className="h-7 w-44 animate-pulse rounded bg-muted" />
          <div className="h-5 w-60 animate-pulse rounded bg-muted" />
          <div className="h-32 w-full animate-pulse rounded bg-muted" />
        </div>
      </aside>
    );
  }

  if (!detail) return null;

  const { lot, history, attachments } = detail;
  const primaryPdf = attachments[0] ?? null;

  return (
    <aside className="flex w-[460px] xl:w-[500px] shrink-0 flex-col overflow-hidden rounded-xl border bg-card/40 min-h-0">
      {/* Header */}
      <div className="shrink-0 border-b bg-background/70 px-5 py-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2">
              <h2 className="font-mono text-lg font-semibold tracking-tight truncate">
                {lot.Lot}
              </h2>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => handleCopy("Lot", lot.Lot)}
                title="คัดลอกเลข Lot"
              >
                <Copy className="size-3.5 text-muted-foreground" />
              </Button>
            </div>

            {lot.Cust_Assy_Lot && (
              <button
                type="button"
                onClick={() => handleCopy("Cust_Assy_Lot", lot.Cust_Assy_Lot)}
                className="inline-flex items-center gap-1.5 rounded-md border bg-background px-2.5 py-1 font-mono text-xs text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
                title="คลิกเพื่อคัดลอก Cust_Assy_Lot"
              >
                <span>Cust_Assy_Lot:</span>
                <span className="font-medium text-foreground">{lot.Cust_Assy_Lot}</span>
                <Copy className="size-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <Button
              variant="outline"
              size="icon"
              className="size-8"
              disabled={!hasPrev}
              onClick={onPrev}
              title="แถวก่อนหน้า"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="size-8"
              disabled={!hasNext}
              onClick={onNext}
              title="แถวถัดไป"
            >
              <ChevronRight className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              onClick={onClose}
              title="ปิด"
            >
              <X className="size-4" />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge name={lot.status_name} color={lot.status_color} />
            {lot.Holdtime && <HoldTimeBadge value={lot.Holdtime} showUnit />}
            {lot.Cust_Code && (
              <span className="text-xs font-mono text-muted-foreground">
                {lot.Cust_Code}
              </span>
            )}
          </div>

          {activeFolderName && onRemoveFromFolder && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1.5 px-2 text-xs text-muted-foreground hover:text-destructive"
              onClick={() => onRemoveFromFolder(lot.id, lot.Lot)}
              title={`เอา Lot นี้ออกจาก "${activeFolderName}" (ไม่ลบจากระบบหลัก)`}
            >
              <FolderMinus className="size-3.5" />
              <span>เอาออกจาก Folder</span>
            </Button>
          )}
        </div>
      </div>

      {/* Primary Update Form */}
      <div className="shrink-0 border-b bg-background/40 px-5 py-4 space-y-3">
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Status</Label>
          <Select
            value={selectedStatusId}
            onValueChange={(v) => setSelectedStatusId(v === "__clear__" ? "" : v)}
          >
            <SelectTrigger className="h-10 w-full text-sm">
              <SelectValue placeholder="เลือก Status..." />
            </SelectTrigger>
            <SelectContent>
              {activeStatuses.map((st) => {
                const palette = getStatusColor(st.color);
                return (
                  <SelectItem key={st.id} value={String(st.id)}>
                    <span className="inline-flex items-center gap-2">
                      <span className={cn("size-2 rounded-full", palette.dot)} />
                      <span>{st.name}</span>
                    </span>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Comment</Label>
          <Textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                void handleSubmitUpdate();
              }
            }}
            placeholder="พิมพ์อัปเดตวันนี้... (กด Ctrl + Enter เพื่อบันทึก)"
            className="min-h-[84px] resize-none text-sm"
          />
        </div>

        <Button
          className="h-9 w-full"
          disabled={submitting || (!selectedStatusId && !comment.trim())}
          onClick={() => void handleSubmitUpdate()}
        >
          {submitting ? "กำลังบันทึก..." : "บันทึกอัปเดต"}
        </Button>
      </div>

      {/* 2 Clean Tabs: History & PDF | Full Excel Data */}
      <Tabs defaultValue="history" className="flex min-h-0 flex-1 flex-col">
        <div className="shrink-0 border-b px-5 py-2.5">
          <TabsList className="grid w-full grid-cols-2 h-9">
            <TabsTrigger value="history" className="text-sm">
              ประวัติ & PDF ({history.length})
            </TabsTrigger>
            <TabsTrigger value="excel" className="text-sm">
              ข้อมูลจาก Excel
            </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: PDF + History Timeline */}
        <TabsContent
          value="history"
          className="mt-0 min-h-0 flex-1 overflow-y-auto px-5 py-4 space-y-5"
        >
          {/* PDF Section */}
          <div>
            <input
              ref={pdfInputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => void handlePdfUpload(e.target.files?.[0])}
            />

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
                  "rounded-lg border bg-background p-3.5 space-y-3 transition-colors",
                  dragOverPdf && "border-primary bg-accent/40"
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="size-5 shrink-0 text-rose-500" />
                  <div className="min-w-0 flex-1">
                    <p
                      className="truncate text-sm font-medium"
                      title={primaryPdf.original_name}
                    >
                      {primaryPdf.original_name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatBytes(primaryPdf.file_size)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    className="h-9 flex-1 gap-1.5 text-sm"
                    onClick={() =>
                      onPreviewPdf(
                        primaryPdf.id,
                        `${lot.Lot} — ${primaryPdf.original_name}`
                      )
                    }
                  >
                    <Eye className="size-4" />
                    เปิดดู PDF
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-9 gap-1.5"
                    disabled={uploadingPdf}
                    onClick={() => pdfInputRef.current?.click()}
                  >
                    <RefreshCw className="size-3.5" />
                    เปลี่ยน
                  </Button>
                  <Button
                    size="icon"
                    variant="outline"
                    className="size-9 text-muted-foreground hover:text-destructive"
                    onClick={() => void handleDeletePdf(primaryPdf)}
                    title="ลบไฟล์ PDF"
                  >
                    <Trash2 className="size-4" />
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
                  "flex w-full items-center justify-center gap-2.5 rounded-lg border border-dashed bg-background/60 px-4 py-4 text-sm text-muted-foreground transition-colors hover:bg-accent/40 hover:text-foreground cursor-pointer",
                  dragOverPdf && "border-primary bg-accent/50 text-foreground"
                )}
              >
                <Upload className="size-4" />
                <span>
                  {uploadingPdf
                    ? "กำลังอัปโหลด PDF..."
                    : "คลิกหรือลากไฟล์ PDF มาแนบที่นี่"}
                </span>
              </button>
            )}
          </div>

          {/* History Timeline */}
          <div className="space-y-3">
            {history.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                ยังไม่มีประวัติการอัปเดต
              </p>
            ) : (
              history.map((entry) => {
                const isEditing = editingId === entry.id;
                return (
                  <div
                    key={entry.id}
                    className="group rounded-lg border bg-background p-3.5 space-y-2"
                  >
                    {isEditing ? (
                      <div className="space-y-2.5">
                        <Select
                          value={editStatusId}
                          onValueChange={setEditStatusId}
                        >
                          <SelectTrigger className="h-9 w-full text-sm">
                            <SelectValue placeholder="เลือก Status..." />
                          </SelectTrigger>
                          <SelectContent>
                            {statuses.map((st) => {
                              const palette = getStatusColor(st.color);
                              return (
                                <SelectItem key={st.id} value={String(st.id)}>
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
                          className="min-h-20 text-sm"
                        />
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setEditingId(null)}
                          >
                            ยกเลิก
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => void handleSaveEditHistory(entry.id)}
                            className="gap-1.5"
                          >
                            <Check className="size-4" />
                            บันทึก
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <StatusBadge
                            name={entry.status_name || null}
                            color={entry.status_color}
                          />
                          <div className="flex items-center gap-1">
                            <span className="text-xs text-muted-foreground">
                              {formatDateTimeShort(entry.created_at)}
                            </span>
                            <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={() => startEditHistory(entry)}
                                className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                                title="แก้ไข"
                              >
                                <Pencil className="size-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteHistory(entry.id)}
                                className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-destructive cursor-pointer"
                                title="ลบ"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>

                        {entry.comment && (
                          <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                            {entry.comment}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </TabsContent>

        {/* TAB 2: Full Excel Data */}
        <TabsContent
          value="excel"
          className="mt-0 min-h-0 flex-1 overflow-y-auto px-5 py-4 space-y-4"
        >
          {COLUMN_GROUPS.map((group) => (
            <div
              key={group.id}
              className="rounded-lg border bg-background p-4 space-y-3"
            >
              <h4 className="text-xs font-semibold text-muted-foreground">
                {group.title}
              </h4>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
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
                      <div className="text-xs text-muted-foreground">{col}</div>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <span
                          className={cn(
                            "text-sm text-foreground break-words",
                            !isWide && "truncate font-mono",
                            !val && "text-muted-foreground/40"
                          )}
                          title={val || ""}
                        >
                          {val || "—"}
                        </span>
                        {val && COPYABLE_FIELDS.has(col) && (
                          <button
                            type="button"
                            onClick={() => void handleCopy(col, val)}
                            className="shrink-0 rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                            title={`คัดลอก ${col}`}
                          >
                            <Copy className="size-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </TabsContent>
      </Tabs>
    </aside>
  );
}

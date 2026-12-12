import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  CheckCircle2,
  FileSpreadsheet,
  Layers,
  RefreshCw,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import type { AppSettingsPayload, ImportPreviewResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

interface ImportExcelDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  savedFilter: AppSettingsPayload["importFilter"];
  onImported: (result: { insertedRows: number; updatedRows: number }) => void;
}

function getTodayStr(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function ImportExcelDialog({
  open,
  onOpenChange,
  savedFilter,
  onImported,
}: ImportExcelDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);

  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null);
  const [selectedSheets, setSelectedSheets] = useState<string[]>([]);
  const [sheetOrder, setSheetOrder] = useState<"ltr" | "rtl">("ltr");
  const [custCodes, setCustCodes] = useState<string[]>([]);
  const [attenDisps, setAttenDisps] = useState<string[]>([]);
  const [importDate, setImportDate] = useState<string>(getTodayStr());
  const [saveFilterAsDefault, setSaveFilterAsDefault] = useState(false);
  const [importExistingStatusComment, setImportExistingStatusComment] = useState(false);

  const resetState = () => {
    setFile(null);
    setPreview(null);
    setSelectedSheets([]);
    setSheetOrder("ltr");
    setCustCodes(savedFilter.custCodes);
    setAttenDisps(savedFilter.attenDisps);
    setImportDate(getTodayStr());
    setSaveFilterAsDefault(false);
    setImportExistingStatusComment(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  useEffect(() => {
    if (open) resetState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const runPreview = async (
    targetFile: File,
    opts: {
      sheetNames?: string[];
      sheetOrder?: "ltr" | "rtl";
      custCodes?: string[];
      attenDisps?: string[];
      useSavedFilter?: boolean;
      isInitial?: boolean;
    }
  ) => {
    setLoadingPreview(true);
    try {
      const data = await api.previewExcel({
        file: targetFile,
        sheetNames: opts.sheetNames,
        sheetOrder: opts.sheetOrder ?? sheetOrder,
        custCodes: opts.custCodes,
        attenDisps: opts.attenDisps,
        useSavedFilter: opts.useSavedFilter,
      });
      setPreview(data);
      setSelectedSheets(data.selectedSheets);
      setSheetOrder(data.sheetOrder);
      setCustCodes(data.appliedFilter.custCodes);
      setAttenDisps(data.appliedFilter.attenDisps);

      if (opts.isInitial) {
        if (data.reportDate) setImportDate(data.reportDate);
        if (data.hasStatusOrCommentColumns) setImportExistingStatusComment(true);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "อ่านไฟล์ Excel ไม่สำเร็จ");
      if (!preview) setFile(null);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleFileSelect = (picked: File | undefined) => {
    if (!picked) return;
    setFile(picked);
    void runPreview(picked, { useSavedFilter: true, isInitial: true });
  };

  const toggleSheet = (name: string) => {
    if (!file || !preview) return;
    const validNames = preview.sheetsInfo.filter((s) => s.valid).map((s) => s.name);
    const next = selectedSheets.includes(name)
      ? selectedSheets.filter((s) => s !== name)
      : validNames.filter((n) => selectedSheets.includes(n) || n === name);

    if (next.length === 0) {
      toast.warning("ต้องเลือกอย่างน้อย 1 Sheet");
      return;
    }
    setSelectedSheets(next);
    void runPreview(file, {
      sheetNames: next,
      sheetOrder,
      custCodes,
      attenDisps,
    });
  };

  const toggleSheetOrder = () => {
    if (!file) return;
    const nextOrder: "ltr" | "rtl" = sheetOrder === "ltr" ? "rtl" : "ltr";
    setSheetOrder(nextOrder);
    void runPreview(file, {
      sheetNames: selectedSheets,
      sheetOrder: nextOrder,
      custCodes,
      attenDisps,
    });
  };

  const toggleCustCode = (val: string) => {
    if (!file) return;
    const next = custCodes.includes(val)
      ? custCodes.filter((c) => c !== val)
      : [...custCodes, val];
    setCustCodes(next);
    setSaveFilterAsDefault(true);
    void runPreview(file, {
      sheetNames: selectedSheets,
      sheetOrder,
      custCodes: next,
      attenDisps,
    });
  };

  const toggleAttenDisp = (val: string) => {
    if (!file) return;
    const next = attenDisps.includes(val)
      ? attenDisps.filter((c) => c !== val)
      : [...attenDisps, val];
    setAttenDisps(next);
    setSaveFilterAsDefault(true);
    void runPreview(file, {
      sheetNames: selectedSheets,
      sheetOrder,
      custCodes,
      attenDisps: next,
    });
  };

  const handleCommit = async () => {
    if (!file || !preview) return;
    setCommitting(true);
    try {
      const res = await api.commitExcel({
        file,
        sheetNames: selectedSheets,
        sheetOrder,
        custCodes,
        attenDisps,
        importDate,
        saveFilterAsDefault,
        importExistingStatusComment,
      });
      toast.success(
        `นำเข้าสำเร็จ ${res.matchedRows} Lot (ใหม่ +${res.insertedRows} / อัปเดต ${res.updatedRows})`
      );
      onImported({
        insertedRows: res.insertedRows,
        updatedRows: res.updatedRows,
      });
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "นำเข้าไม่สำเร็จ");
    } finally {
      setCommitting(false);
    }
  };

  const validSheets = preview?.sheetsInfo.filter((s) => s.valid) ?? [];
  const isMultiSheet = validSheets.length > 1;
  const orderedPreviewSheets = preview?.selectedSheets ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-[94vw] max-w-2xl sm:max-w-2xl flex-col gap-5 p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <FileSpreadsheet className="size-5" />
            <span>นำเข้าไฟล์ Excel</span>
          </DialogTitle>
          <DialogDescription className="text-sm">
            รองรับทั้งไฟล์ Daily รายวัน และไฟล์เก่าหลาย Sheet (Lot เดิมจะถูกอัปเดตทับโดยเก็บ History & PDF ไว้ครบ)
          </DialogDescription>
        </DialogHeader>

        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(e) => handleFileSelect(e.target.files?.[0])}
        />

        {!file || (!preview && loadingPreview) ? (
          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleFileSelect(e.dataTransfer.files?.[0]);
            }}
            className={cn(
              "flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed bg-muted/20 p-8 text-center transition-colors hover:bg-muted/40 cursor-pointer",
              dragOver && "border-primary bg-accent/40"
            )}
          >
            <div className="flex size-12 items-center justify-center rounded-full border bg-background">
              {loadingPreview ? (
                <RefreshCw className="size-5 animate-spin text-muted-foreground" />
              ) : (
                <Upload className="size-5 text-muted-foreground" />
              )}
            </div>
            <p className="text-sm font-medium">
              {loadingPreview
                ? "กำลังอ่านไฟล์ Excel..."
                : "คลิกเพื่อเลือกไฟล์ หรือ ลากไฟล์ Excel มาวางที่นี่"}
            </p>
            <p className="text-xs text-muted-foreground">
              รองรับ .xlsx / .xls / .csv
            </p>
          </div>
        ) : preview ? (
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            {/* Selected File Header */}
            <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/30 px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileSpreadsheet className="size-5 shrink-0 text-emerald-500" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{preview.filename}</p>
                  <p className="text-xs text-muted-foreground">
                    พบ {preview.totalRows.toLocaleString()} แถว
                    {preview.skippedSummaryRows > 0
                      ? ` · ตัดแถว Sum ออก ${preview.skippedSummaryRows} แถว`
                      : ""}
                  </p>
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={resetState} className="gap-1.5">
                <X className="size-4" />
                เปลี่ยนไฟล์
              </Button>
            </div>

            {/* Multi-Sheet Selector (shown only when >1 valid sheet) */}
            {isMultiSheet && (
              <div className="rounded-lg border p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label className="flex items-center gap-2 text-sm font-medium">
                    <Layers className="size-4" />
                    <span>
                      เลือก Sheet ({selectedSheets.length}/{validSheets.length})
                    </span>
                  </Label>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={toggleSheetOrder}
                    className="h-8 gap-1.5 text-xs"
                  >
                    <ArrowLeftRight className="size-3.5" />
                    <span>
                      {sheetOrder === "ltr"
                        ? "ซ้าย → ขวา (เก่า→ใหม่)"
                        : "ขวา → ซ้าย (เก่า→ใหม่)"}
                    </span>
                  </Button>
                </div>

                {orderedPreviewSheets.length >= 2 && (
                  <p className="text-xs text-muted-foreground">
                    ลำดับอ่าน: {orderedPreviewSheets[0]} →{" "}
                    {orderedPreviewSheets[orderedPreviewSheets.length - 1]}
                  </p>
                )}

                <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                  {validSheets.map((sh) => {
                    const active = selectedSheets.includes(sh.name);
                    return (
                      <button
                        key={sh.name}
                        type="button"
                        onClick={() => toggleSheet(sh.name)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "bg-background text-muted-foreground hover:bg-accent hover:text-foreground"
                        )}
                      >
                        <span>{sh.name}</span>
                        <span className="opacity-70">({sh.rowCount})</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Cust_Code & ATTEN_DISP Filters */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-medium">Cust_Code</Label>
                  {custCodes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!file) return;
                        setCustCodes([]);
                        setSaveFilterAsDefault(true);
                        void runPreview(file, {
                          sheetNames: selectedSheets,
                          sheetOrder,
                          custCodes: [],
                          attenDisps,
                        });
                      }}
                      className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      เลือกทั้งหมด
                    </button>
                  )}
                </div>
                <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                  {preview.distinctCustCodes.map((opt) => {
                    const active = custCodes.includes(opt.value);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => toggleCustCode(opt.value)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "bg-background text-foreground hover:bg-accent"
                        )}
                      >
                        <span className="font-mono">{opt.value}</span>
                        <span className="opacity-70">({opt.count})</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-lg border p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-medium">ATTEN_DISP</Label>
                  {attenDisps.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!file) return;
                        setAttenDisps([]);
                        setSaveFilterAsDefault(true);
                        void runPreview(file, {
                          sheetNames: selectedSheets,
                          sheetOrder,
                          custCodes,
                          attenDisps: [],
                        });
                      }}
                      className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      เลือกทั้งหมด
                    </button>
                  )}
                </div>
                <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                  {preview.distinctAttenDisps.map((opt) => {
                    const active = attenDisps.includes(opt.value);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => toggleAttenDisp(opt.value)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "bg-background text-foreground hover:bg-accent"
                        )}
                      >
                        <span>{opt.value}</span>
                        <span className="opacity-70">({opt.count})</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Clean 3-Stat Summary */}
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-lg border bg-card p-3.5">
                <div className="text-xs text-muted-foreground">ที่จะนำเข้าทั้งหมด</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums">
                  {preview.summary.matchedUniqueLots.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg border bg-card p-3.5">
                <div className="text-xs text-muted-foreground">Lot ใหม่</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-emerald-500">
                  +{preview.summary.newCount.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg border bg-card p-3.5">
                <div className="text-xs text-muted-foreground">อัปเดต Lot เดิม</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-sky-500">
                  {preview.summary.existingCount.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Options */}
            <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Label className="text-sm">วันที่นำเข้า</Label>
                <Input
                  type="date"
                  value={importDate}
                  onChange={(e) => setImportDate(e.target.value)}
                  className="h-9 w-44 text-sm"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                <Checkbox
                  checked={saveFilterAsDefault}
                  onCheckedChange={(v) => setSaveFilterAsDefault(Boolean(v))}
                />
                <span>จำเงื่อนไข Cust_Code / ATTEN_DISP นี้ไว้ใช้รอบถัดไป</span>
              </label>

              {preview.hasStatusOrCommentColumns && (
                <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                  <Checkbox
                    checked={importExistingStatusComment}
                    onCheckedChange={(v) =>
                      setImportExistingStatusComment(Boolean(v))
                    }
                  />
                  <span>
                    นำเข้าคอลัมน์ Status & Comment ที่มีในไฟล์นี้เป็น History ด้วย
                  </span>
                </label>
              )}
            </div>
          </div>
        ) : null}

        <DialogFooter className="border-t pt-4">
          <Button variant="outline" className="h-9" onClick={() => onOpenChange(false)}>
            ยกเลิก
          </Button>
          <Button
            className="h-9 gap-2 px-5"
            disabled={
              !preview ||
              preview.summary.matchedUniqueLots === 0 ||
              committing ||
              loadingPreview
            }
            onClick={() => void handleCommit()}
          >
            <CheckCircle2 className="size-4" />
            <span>
              {committing
                ? "กำลังนำเข้า..."
                : `ยืนยันนำเข้า (${preview?.summary.matchedUniqueLots ?? 0} Lot)`}
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

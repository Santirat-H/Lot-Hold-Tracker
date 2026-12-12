import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  FileSpreadsheet,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
  const [selectedSheet, setSelectedSheet] = useState<string | undefined>(undefined);
  const [custCodes, setCustCodes] = useState<string[]>([]);
  const [attenDisps, setAttenDisps] = useState<string[]>([]);
  const [importDate, setImportDate] = useState<string>(getTodayStr());
  const [saveFilterAsDefault, setSaveFilterAsDefault] = useState(false);
  const [importExistingStatusComment, setImportExistingStatusComment] = useState(false);

  const resetState = () => {
    setFile(null);
    setPreview(null);
    setSelectedSheet(undefined);
    setCustCodes(savedFilter.custCodes);
    setAttenDisps(savedFilter.attenDisps);
    setImportDate(getTodayStr());
    setSaveFilterAsDefault(false);
    setImportExistingStatusComment(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  useEffect(() => {
    if (open) {
      resetState();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const runPreview = async (
    targetFile: File,
    opts: {
      sheetName?: string;
      custCodes?: string[];
      attenDisps?: string[];
      useSavedFilter?: boolean;
    }
  ) => {
    setLoadingPreview(true);
    try {
      const data = await api.previewExcel({
        file: targetFile,
        sheetName: opts.sheetName,
        custCodes: opts.custCodes,
        attenDisps: opts.attenDisps,
        useSavedFilter: opts.useSavedFilter,
      });
      setPreview(data);
      setSelectedSheet(data.selectedSheet);
      setCustCodes(data.appliedFilter.custCodes);
      setAttenDisps(data.appliedFilter.attenDisps);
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
    void runPreview(picked, { useSavedFilter: true });
  };

  const toggleCustCode = (val: string) => {
    if (!file) return;
    const next = custCodes.includes(val)
      ? custCodes.filter((c) => c !== val)
      : [...custCodes, val];
    setCustCodes(next);
    setSaveFilterAsDefault(true);
    void runPreview(file, {
      sheetName: selectedSheet,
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
      sheetName: selectedSheet,
      custCodes,
      attenDisps: next,
    });
  };

  const handleSheetChange = (sheet: string) => {
    if (!file) return;
    setSelectedSheet(sheet);
    void runPreview(file, {
      sheetName: sheet,
      custCodes,
      attenDisps,
    });
  };

  const handleCommit = async () => {
    if (!file || !preview) return;
    setCommitting(true);
    try {
      const res = await api.commitExcel({
        file,
        sheetName: selectedSheet,
        custCodes,
        attenDisps,
        importDate,
        saveFilterAsDefault,
        importExistingStatusComment,
      });
      toast.success(
        `นำเข้าสำเร็จ ${res.matchedRows} รายการ (ใหม่ ${res.insertedRows} / อัปเดตเดิม ${res.updatedRows})`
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-[94vw] max-w-4xl sm:max-w-4xl flex-col gap-4 p-5">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="size-4" />
            <span>นำเข้าไฟล์ Excel ประจำวัน (Smart Import)</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            ลากไฟล์ Excel รวมจากอีเมลเข้ามา ระบบจะกรองตาม{" "}
            <span className="font-mono text-foreground">Cust_Code</span> และ{" "}
            <span className="font-mono text-foreground">ATTEN_DISP</span>{" "}
            พร้อมอัปเดต Lot เดิมทับข้อมูลล่าสุดโดยเก็บ History & PDF ไว้ครบ 100%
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
              "flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed bg-muted/20 p-8 text-center transition-colors hover:bg-muted/40 cursor-pointer",
              dragOver && "border-primary bg-accent/40"
            )}
          >
            <div className="flex size-11 items-center justify-center rounded-full border bg-background">
              {loadingPreview ? (
                <RefreshCw className="size-5 animate-spin text-muted-foreground" />
              ) : (
                <Upload className="size-5 text-muted-foreground" />
              )}
            </div>
            <p className="text-sm font-medium">
              {loadingPreview
                ? "กำลังอ่านและวิเคราะห์ไฟล์ Excel..."
                : "คลิกเพื่อเลือกไฟล์ หรือ ลากไฟล์ Excel (.xlsx / .xls / .csv) มาวางที่นี่"}
            </p>
            <p className="text-xs text-muted-foreground">
              {savedFilter.custCodes.length > 0 || savedFilter.attenDisps.length > 0
                ? `จะใช้เงื่อนไขกรองเริ่มต้นอัตโนมัติ: Cust_Code (${
                    savedFilter.custCodes.join(", ") || "ทั้งหมด"
                  }) • ATTEN_DISP (${savedFilter.attenDisps.join(", ") || "ทั้งหมด"})`
                : "คุณสามารถเลือกติ๊กกรอง Cust_Code และ ATTEN_DISP ได้ทันทีหลังเลือกไฟล์"}
            </p>
          </div>
        ) : preview ? (
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
            {/* File info bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <FileSpreadsheet className="size-4 text-emerald-500 shrink-0" />
                <span className="font-medium truncate">{preview.filename}</span>
                <span className="text-muted-foreground shrink-0">
                  (หัวตารางแถวที่ {preview.headerRowIndex} • พบ {preview.detectedColumns.length}/26 คอลัมน์)
                </span>
              </div>

              <div className="flex items-center gap-2">
                {preview.sheetNames.length > 1 && (
                  <Select value={selectedSheet} onValueChange={handleSheetChange}>
                    <SelectTrigger size="sm" className="h-7 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {preview.sheetNames.map((s) => (
                        <SelectItem key={s} value={s} className="text-xs">
                          Sheet: {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={resetState}
                  className="gap-1 text-muted-foreground"
                >
                  <X className="size-3" />
                  เปลี่ยนไฟล์
                </Button>
              </div>
            </div>

            {/* Interactive Cust_Code & ATTEN_DISP Filter Chips */}
            <div className="grid gap-3 md:grid-cols-2">
              {/* Cust_Code chips */}
              <div className="rounded-lg border p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">
                    กรอง Cust_Code{" "}
                    <span className="font-normal text-muted-foreground">
                      ({custCodes.length === 0 ? "ทั้งหมด" : `เลือก ${custCodes.length}`})
                    </span>
                  </Label>
                  {custCodes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!file) return;
                        setCustCodes([]);
                        setSaveFilterAsDefault(true);
                        void runPreview(file, {
                          sheetName: selectedSheet,
                          custCodes: [],
                          attenDisps,
                        });
                      }}
                      className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      เลือกทั้งหมด
                    </button>
                  )}
                </div>
                <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
                  {preview.distinctCustCodes.map((opt) => {
                    const active = custCodes.includes(opt.value);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => toggleCustCode(opt.value)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] transition-colors cursor-pointer",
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

              {/* ATTEN_DISP chips */}
              <div className="rounded-lg border p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">
                    กรอง ATTEN_DISP{" "}
                    <span className="font-normal text-muted-foreground">
                      ({attenDisps.length === 0 ? "ทั้งหมด" : `เลือก ${attenDisps.length}`})
                    </span>
                  </Label>
                  {attenDisps.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!file) return;
                        setAttenDisps([]);
                        setSaveFilterAsDefault(true);
                        void runPreview(file, {
                          sheetName: selectedSheet,
                          custCodes,
                          attenDisps: [],
                        });
                      }}
                      className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      เลือกทั้งหมด
                    </button>
                  )}
                </div>
                <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
                  {preview.distinctAttenDisps.map((opt) => {
                    const active = attenDisps.includes(opt.value);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => toggleAttenDisp(opt.value)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] transition-colors cursor-pointer",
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

            {/* Summary KPI cards */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg border bg-card p-2.5">
                <div className="text-[11px] text-muted-foreground">ทั้งหมดในไฟล์</div>
                <div className="mt-0.5 text-lg font-bold tabular-nums">
                  {preview.totalRows.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg border bg-card p-2.5">
                <div className="text-[11px] text-muted-foreground">ตรงเงื่อนไข</div>
                <div className="mt-0.5 text-lg font-bold tabular-nums">
                  {preview.summary.matchedRows.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-2.5">
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                  Lot ใหม่ (Status ว่าง)
                </div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  +{preview.summary.newCount.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-2.5">
                <div className="text-[11px] text-sky-600 dark:text-sky-400">
                  อัปเดต Lot เดิม (เก็บ History)
                </div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-sky-600 dark:text-sky-400">
                  {preview.summary.existingCount.toLocaleString()}
                </div>
              </div>
            </div>

            {preview.summary.existingCount > 0 && (
              <div className="flex items-center gap-2 rounded-md border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-700 dark:text-sky-300">
                <ShieldCheck className="size-4 shrink-0" />
                <span>
                  พบ Lot เดิม {preview.summary.existingCount} รายการ — ระบบจะทับเฉพาะข้อมูลจาก Excel (เช่น Holdtime, Aging_DC) โดย{" "}
                  <strong>ไม่ลบ Status, Comment History และไฟล์ PDF เดิม</strong> และจะไม่มีแถวซ้ำแน่นอน
                </span>
              </div>
            )}

            {/* Preview Table */}
            <div className="rounded-lg border overflow-hidden">
              <div className="flex items-center justify-between border-b bg-muted/40 px-3 py-1.5 text-[11px] text-muted-foreground">
                <span>
                  ตัวอย่างข้อมูลที่จะนำเข้า (แสดง {preview.previewRows.length} จาก{" "}
                  {preview.summary.matchedRows} รายการ)
                </span>
                {loadingPreview && (
                  <span className="inline-flex items-center gap-1">
                    <RefreshCw className="size-3 animate-spin" /> กำลังคำนวณ...
                  </span>
                )}
              </div>
              <div className="max-h-52 overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>การจัดการ</TableHead>
                      <TableHead>Lot</TableHead>
                      <TableHead>Cust_Assy_Lot</TableHead>
                      <TableHead>Cust_Code</TableHead>
                      <TableHead>ATTEN_DISP</TableHead>
                      <TableHead>Holdtime</TableHead>
                      <TableHead>Reason</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.previewRows.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={7}
                          className="h-20 text-center text-xs text-muted-foreground"
                        >
                          ไม่มีแถวข้อมูลที่ตรงกับตัวกรองที่เลือก
                        </TableCell>
                      </TableRow>
                    ) : (
                      preview.previewRows.map((row) => (
                        <TableRow key={row.Lot}>
                          <TableCell>
                            {row.action === "insert" ? (
                              <Badge
                                variant="outline"
                                className="border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 text-[10px]"
                              >
                                ใหม่
                              </Badge>
                            ) : (
                              <div className="flex items-center gap-1">
                                <Badge
                                  variant="outline"
                                  className="border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-300 text-[10px]"
                                >
                                  อัปเดตทับ
                                </Badge>
                                {row.existingHistoryCount > 0 && (
                                  <span className="text-[10px] text-muted-foreground">
                                    (เก็บ {row.existingHistoryCount} ประวัติ)
                                  </span>
                                )}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="font-mono font-medium">
                            {row.Lot}
                          </TableCell>
                          <TableCell className="font-mono">
                            {row.Cust_Assy_Lot || "—"}
                          </TableCell>
                          <TableCell className="font-mono">{row.Cust_Code}</TableCell>
                          <TableCell>{row.ATTEN_DISP}</TableCell>
                          <TableCell className="font-mono">
                            {row.prevHoldtime && row.prevHoldtime !== row.Holdtime
                              ? `${row.prevHoldtime} → ${row.Holdtime}`
                              : row.Holdtime || "—"}
                          </TableCell>
                          <TableCell className="max-w-[180px] truncate">
                            {row.Reason || "—"}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            {/* Import options */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/20 p-3">
              <div className="flex items-center gap-2">
                <Label className="text-xs whitespace-nowrap">วันที่นำเข้า:</Label>
                <Input
                  type="date"
                  value={importDate}
                  onChange={(e) => setImportDate(e.target.value)}
                  className="h-8 w-38 text-xs"
                />
              </div>

              <div className="flex flex-col gap-1.5 sm:items-end">
                <label className="flex cursor-pointer items-center gap-2 text-xs">
                  <Checkbox
                    checked={saveFilterAsDefault}
                    onCheckedChange={(v) => setSaveFilterAsDefault(Boolean(v))}
                  />
                  <span>จำค่ากรอง Cust_Code / ATTEN_DISP นี้ไว้ใช้รอบถัดไป</span>
                </label>

                {preview.hasStatusOrCommentColumns && (
                  <label className="flex cursor-pointer items-center gap-2 text-xs">
                    <Checkbox
                      checked={importExistingStatusComment}
                      onCheckedChange={(v) =>
                        setImportExistingStatusComment(Boolean(v))
                      }
                    />
                    <span>
                      นำเข้าคอลัมน์ Status & Comment ที่มีอยู่ในไฟล์นี้ด้วย (สำหรับไฟล์เก่า)
                    </span>
                  </label>
                )}
              </div>
            </div>
          </div>
        ) : null}

        <DialogFooter className="border-t pt-3">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            ยกเลิก
          </Button>
          <Button
            size="sm"
            disabled={
              !preview ||
              preview.summary.matchedRows === 0 ||
              committing ||
              loadingPreview
            }
            onClick={() => void handleCommit()}
            className="gap-1.5"
          >
            <CheckCircle2 className="size-4" />
            <span>
              {committing
                ? "กำลังนำเข้า..."
                : `ยืนยันนำเข้า (${preview?.summary.matchedRows ?? 0} รายการ)`}
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

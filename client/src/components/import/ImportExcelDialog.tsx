import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  CheckCircle2,
  FileSpreadsheet,
  Layers,
  RefreshCw,
  ShieldCheck,
  Sparkles,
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
    if (open) {
      resetState();
    }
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
        if (data.reportDate) {
          setImportDate(data.reportDate);
        }
        // Auto-enable importing Status & Comment when uploading an old personal Excel file that already has them
        if (data.hasStatusOrCommentColumns) {
          setImportExistingStatusComment(true);
        }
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

  const selectAllValidSheets = () => {
    if (!file || !preview) return;
    const validNames = preview.sheetsInfo.filter((s) => s.valid).map((s) => s.name);
    setSelectedSheets(validNames);
    void runPreview(file, {
      sheetNames: validNames,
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
        `นำเข้าสำเร็จ ${res.matchedRows} Lot (ใหม่ +${res.insertedRows} / อัปเดต ${res.updatedRows}${
          res.importedHistoryCount > 0
            ? ` / History +${res.importedHistoryCount}`
            : ""
        })`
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
  const invalidSheets = preview?.sheetsInfo.filter((s) => !s.valid) ?? [];
  const isMultiSheet = validSheets.length > 1;
  const orderedPreviewSheets = preview?.selectedSheets ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] w-[95vw] max-w-4xl sm:max-w-4xl flex-col gap-4 p-5">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="size-4" />
            <span>นำเข้าไฟล์ Excel (Daily Report / ไฟล์เก่าหลาย Sheet)</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            รองรับทั้ง <strong>ไฟล์ Daily จากเมล</strong> (ตัดหัวกระดาษ 2 แถวบน + แถว Sum + เติมกลุ่ม{" "}
            <span className="font-mono text-foreground">Cust_Code</span> อัตโนมัติ) และ{" "}
            <strong>ไฟล์เก่าหลาย Sheet</strong> (รวม Lot ไม่ซ้ำ + ต่อ History ข้ามวันให้อัตโนมัติ)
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
                ? "กำลังสแกนทุก Sheet และวิเคราะห์ไฟล์ Excel..."
                : "คลิกเพื่อเลือกไฟล์ หรือ ลากไฟล์ Excel (.xlsx / .xls / .csv) มาวางที่นี่"}
            </p>
            <p className="text-xs text-muted-foreground">
              {savedFilter.custCodes.length > 0 || savedFilter.attenDisps.length > 0
                ? `เงื่อนไขกรองเริ่มต้น: Cust_Code (${
                    savedFilter.custCodes.join(", ") || "ทั้งหมด"
                  }) • ATTEN_DISP (${savedFilter.attenDisps.join(", ") || "ทั้งหมด"})`
                : "รองรับทั้งไฟล์ Daily รายวัน และไฟล์เก่าที่มีหลายสิบ Sheet หลายเดือน"}
            </p>
          </div>
        ) : preview ? (
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
            {/* File info & Auto-cleaning summary bar */}
            <div className="rounded-md border bg-muted/30 px-3 py-2 text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FileSpreadsheet className="size-4 text-emerald-500 shrink-0" />
                  <span className="font-medium truncate">{preview.filename}</span>
                  <span className="text-muted-foreground shrink-0">
                    (หัวตารางแถวที่ {preview.headerRowIndex} • พบ{" "}
                    {preview.detectedColumns.length}/26 คอลัมน์)
                  </span>
                </div>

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

              {(preview.skippedSummaryRows > 0 ||
                preview.forwardFilledRows > 0 ||
                preview.reportDate) && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Sparkles className="size-3 text-amber-500 shrink-0" />
                  <span>ปรับข้อมูลอัตโนมัติ:</span>
                  {preview.reportDate && (
                    <Badge variant="secondary" className="text-[10px] font-normal">
                      วันที่รายงาน {preview.reportDate}
                    </Badge>
                  )}
                  {preview.forwardFilledRows > 0 && (
                    <Badge variant="secondary" className="text-[10px] font-normal">
                      เติมกลุ่ม Area/Cust_Code ให้ {preview.forwardFilledRows} แถว
                    </Badge>
                  )}
                  {preview.skippedSummaryRows > 0 && (
                    <Badge variant="secondary" className="text-[10px] font-normal">
                      ตัดแถว Sum/ขีดคั่นออก {preview.skippedSummaryRows} แถว
                    </Badge>
                  )}
                </div>
              )}
            </div>

            {/* Multi-Sheet Selector Panel (automatically shown when workbook has >1 valid sheets!) */}
            {isMultiSheet && (
              <div className="rounded-lg border p-3 space-y-2.5 bg-card/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Layers className="size-3.5 text-foreground" />
                    <Label className="text-xs font-semibold">
                      พบไฟล์หลาย Sheet ({selectedSheets.length}/{validSheets.length} ชีตที่เลือก)
                    </Label>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={toggleSheetOrder}
                      className="h-6 gap-1 text-[11px]"
                      title="กำหนดลำดับวันของชีต เพื่อให้ History เรียงจากเก่าไปใหม่ได้ถูกต้อง"
                    >
                      <ArrowLeftRight className="size-3" />
                      <span>
                        ลำดับอ่าน:{" "}
                        {sheetOrder === "ltr"
                          ? "ซ้าย → ขวา (เก่า→ใหม่)"
                          : "ขวา → ซ้าย (เก่า→ใหม่)"}
                      </span>
                    </Button>

                    {selectedSheets.length < validSheets.length && (
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={selectAllValidSheets}
                        className="h-6 text-[11px]"
                      >
                        เลือกทุกชีต
                      </Button>
                    )}
                  </div>
                </div>

                {orderedPreviewSheets.length >= 2 && (
                  <p className="text-[11px] text-muted-foreground">
                    จะอ่านไล่จากเก่าสุด{" "}
                    <span className="font-mono text-foreground">
                      {orderedPreviewSheets[0]}
                    </span>{" "}
                    → ใหม่สุด{" "}
                    <span className="font-mono text-foreground">
                      {orderedPreviewSheets[orderedPreviewSheets.length - 1]}
                    </span>{" "}
                    (Lot ล่าสุดจะทับค่าจากชีตเก่า ส่วน Status & Comment ที่เปลี่ยนไปจะต่อเป็น History)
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
                          "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] transition-colors cursor-pointer",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "bg-background text-muted-foreground hover:bg-accent hover:text-foreground"
                        )}
                        title={
                          sh.inferredDate
                            ? `เดาวันที่จากชื่อชีต: ${sh.inferredDate}`
                            : undefined
                        }
                      >
                        <span>{sh.name}</span>
                        <span className="opacity-70">({sh.rowCount})</span>
                      </button>
                    );
                  })}
                  {invalidSheets.map((sh) => (
                    <span
                      key={sh.name}
                      className="inline-flex items-center gap-1 rounded-md border border-dashed px-2 py-0.5 text-[11px] text-muted-foreground/60"
                      title={sh.reason}
                    >
                      <span>{sh.name}</span>
                      <span>(ข้าม)</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Interactive Cust_Code & ATTEN_DISP Filter Chips */}
            <div className="grid gap-3 md:grid-cols-2">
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
                          sheetNames: selectedSheets,
                          sheetOrder,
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
                          sheetNames: selectedSheets,
                          sheetOrder,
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
                <div className="text-[11px] text-muted-foreground">
                  แถวทั้งหมด{isMultiSheet ? ` (${selectedSheets.length} ชีต)` : ""}
                </div>
                <div className="mt-0.5 text-lg font-bold tabular-nums">
                  {preview.totalRows.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg border bg-card p-2.5">
                <div className="text-[11px] text-muted-foreground">
                  Unique Lot ที่ตรงเงื่อนไข
                </div>
                <div className="mt-0.5 text-lg font-bold tabular-nums">
                  {preview.summary.matchedUniqueLots.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-2.5">
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                  Lot ใหม่ที่จะเพิ่ม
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
                  พบ Lot เดิมในระบบ {preview.summary.existingCount} รายการ — ระบบจะทับเฉพาะข้อมูลจาก Excel โดย{" "}
                  <strong>ไม่ลบ Status, Comment History และไฟล์ PDF เดิม</strong> และไม่มีแถวซ้ำแน่นอน
                </span>
              </div>
            )}

            {/* Preview Table */}
            <div className="rounded-lg border overflow-hidden">
              <div className="flex items-center justify-between border-b bg-muted/40 px-3 py-1.5 text-[11px] text-muted-foreground">
                <span>
                  ตัวอย่างข้อมูล (แสดง {preview.previewRows.length} จาก{" "}
                  {preview.summary.matchedUniqueLots} Lot
                  {preview.summary.repeatedAcrossSheets > 0
                    ? ` • รวมแถวที่ซ้ำข้ามชีต ${preview.summary.repeatedAcrossSheets} แถว`
                    : ""}
                  )
                </span>
                {loadingPreview && (
                  <span className="inline-flex items-center gap-1">
                    <RefreshCw className="size-3 animate-spin" /> กำลังคำนวณ...
                  </span>
                )}
              </div>
              <div className="max-h-48 overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>การจัดการ</TableHead>
                      <TableHead>Lot</TableHead>
                      <TableHead>Cust_Assy_Lot</TableHead>
                      <TableHead>Cust_Code</TableHead>
                      <TableHead>ATTEN_DISP</TableHead>
                      <TableHead>Holdtime</TableHead>
                      {preview.hasStatusOrCommentColumns && (
                        <TableHead>Status / Comment ในไฟล์</TableHead>
                      )}
                      <TableHead>Reason</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.previewRows.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={preview.hasStatusOrCommentColumns ? 8 : 7}
                          className="h-20 text-center text-xs text-muted-foreground"
                        >
                          ไม่มีแถวข้อมูลที่ตรงกับตัวกรองที่เลือก
                        </TableCell>
                      </TableRow>
                    ) : (
                      preview.previewRows.map((row) => (
                        <TableRow key={row.Lot}>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              {row.action === "insert" ? (
                                <Badge
                                  variant="outline"
                                  className="border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 text-[10px]"
                                >
                                  ใหม่
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-300 text-[10px]"
                                >
                                  อัปเดตทับ
                                </Badge>
                              )}
                              {row.occurrencesCount > 1 && (
                                <span className="text-[10px] text-muted-foreground">
                                  ({row.occurrencesCount} ชีต)
                                </span>
                              )}
                            </div>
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
                          {preview.hasStatusOrCommentColumns && (
                            <TableCell className="max-w-[180px] truncate text-[11px]">
                              {[row.importedStatus, row.importedComment]
                                .filter(Boolean)
                                .join(" · ") || "—"}
                            </TableCell>
                          )}
                          <TableCell className="max-w-[160px] truncate">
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
                <Label className="text-xs whitespace-nowrap">
                  {isMultiSheet ? "วันที่สำรอง (หากชื่อชีตไม่ใช่วันที่):" : "วันที่นำเข้า:"}
                </Label>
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
                      นำเข้าคอลัมน์ Status & Comment ที่มีอยู่ในไฟล์นี้เป็น History{" "}
                      {preview.summary.estimatedHistoryEntries > 0 && (
                        <strong className="text-foreground">
                          (~{preview.summary.estimatedHistoryEntries} รายการ)
                        </strong>
                      )}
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
              preview.summary.matchedUniqueLots === 0 ||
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
                : `ยืนยันนำเข้า (${preview?.summary.matchedUniqueLots ?? 0} Lot)`}
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

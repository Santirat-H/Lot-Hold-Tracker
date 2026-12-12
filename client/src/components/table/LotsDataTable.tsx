import { useMemo } from "react";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileSpreadsheet,
  FileText,
  History,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { StatusBadge } from "@/components/StatusBadge";
import type { AppSettingsPayload, LotRecord } from "@/lib/types";
import { cn, copyToClipboard, parseNumericValue } from "@/lib/utils";

interface LotsDataTableProps {
  items: LotRecord[];
  loading: boolean;
  total: number;
  allTotal: number;
  page: number;
  pageSize: number;
  totalPages: number;
  latestImportDate: string | null;
  selectedLotId: number | null;
  visibleColumns: string[];
  agingThresholds: AppSettingsPayload["agingThresholds"];
  sortBy: string;
  sortDir: "asc" | "desc";
  onSortChange: (colId: string) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onSelectLot: (lot: LotRecord) => void;
  onPreviewPdf: (attachmentId: number, title: string) => void;
  onOpenImport: () => void;
}

const EXTRA_EXCEL_COLUMNS: Array<{ id: keyof LotRecord; label: string; mono?: boolean; maxW?: string }> = [
  { id: "Cust_Code", label: "Cust_Code", mono: true },
  { id: "ATTEN_DISP", label: "ATTEN_DISP" },
  { id: "Package_Code", label: "Package_Code", mono: true },
  { id: "Product_No", label: "Product_No", mono: true },
  { id: "Operation_Code", label: "Operation_Code", mono: true },
  { id: "Qtyin", label: "Qtyin", mono: true },
  { id: "Holddate", label: "Holddate", mono: true },
  { id: "Holdtime", label: "Holdtime", mono: true },
  { id: "Aging_DC", label: "Aging_DC", mono: true },
  { id: "Cum_CYC", label: "Cum_CYC", mono: true },
  { id: "Reason", label: "Reason", maxW: "max-w-[200px]" },
  { id: "Reason_Detail", label: "Reason_Detail", maxW: "max-w-[240px]" },
  { id: "EIR", label: "EIR", mono: true },
  { id: "Area", label: "Area" },
  { id: "Grp", label: "Grp" },
  { id: "Plant", label: "Plant" },
  { id: "Wafer_Lot_No", label: "Wafer_Lot_No", mono: true },
  { id: "Product_Spec", label: "Product_Spec", mono: true },
  { id: "Test_Spec", label: "Test_Spec", mono: true },
  { id: "Product_Revision", label: "Product_Revision", mono: true },
  { id: "DC", label: "DC", mono: true },
  { id: "PT_Start_Date", label: "PT_Start_Date", mono: true },
  { id: "DateTime_In", label: "DateTime_In", mono: true },
  { id: "Lot_In_Time", label: "Lot_In_Time", mono: true },
  { id: "first_seen_date", label: "วันที่นำเข้าครั้งแรก", mono: true },
  { id: "last_seen_date", label: "พบในไฟล์ล่าสุด", mono: true },
];

export function LotsDataTable({
  items,
  loading,
  total,
  allTotal,
  page,
  pageSize,
  totalPages,
  latestImportDate,
  selectedLotId,
  visibleColumns,
  agingThresholds,
  sortBy,
  sortDir,
  onSortChange,
  onPageChange,
  onPageSizeChange,
  onSelectLot,
  onPreviewPdf,
  onOpenImport,
}: LotsDataTableProps) {
  const handleCopy = async (e: React.MouseEvent, label: string, value: string) => {
    e.stopPropagation();
    if (!value) return;
    const ok = await copyToClipboard(value);
    if (ok) toast.success(`คัดลอก ${label}: ${value}`);
  };

  const renderSortIcon = (colId: string) => {
    if (sortBy !== colId) return <ArrowUpDown className="size-3 opacity-35" />;
    return sortDir === "asc" ? (
      <ArrowUp className="size-3 text-foreground" />
    ) : (
      <ArrowDown className="size-3 text-foreground" />
    );
  };

  const renderSortableHeader = (colId: string, label: string) => (
    <button
      type="button"
      onClick={() => onSortChange(colId)}
      className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
    >
      <span>{label}</span>
      {renderSortIcon(colId)}
    </button>
  );

  const columns = useMemo<ColumnDef<LotRecord>[]>(() => {
    const visibleSet = new Set(visibleColumns);

    const defs: ColumnDef<LotRecord>[] = [
      // Sticky 1: Lot (Unique PK)
      {
        id: "Lot",
        header: () => renderSortableHeader("Lot", "Lot"),
        cell: ({ row }) => {
          const lot = row.original;
          const isMissingLatest =
            Boolean(latestImportDate) &&
            lot.last_seen_date < latestImportDate! &&
            !lot.status_is_closed;

          return (
            <div className="group flex items-center gap-1.5 min-w-[130px]">
              <span className="font-mono font-semibold text-foreground">
                {lot.Lot}
              </span>
              {isMissingLatest && (
                <span
                  title="ไม่พบในไฟล์ Excel ล่าสุด (อาจปลด Hold แล้ว)"
                  className="text-sky-500"
                >
                  <AlertCircle className="size-3.5" />
                </span>
              )}
              <button
                type="button"
                onClick={(e) => handleCopy(e, "Lot", lot.Lot)}
                className="opacity-0 group-hover:opacity-100 rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground transition-opacity cursor-pointer"
                title="คัดลอกเลข Lot"
              >
                <Copy className="size-3" />
              </button>
            </div>
          );
        },
      },
      // Sticky 2: Status
      {
        id: "Status",
        header: () => renderSortableHeader("status_name", "Status"),
        cell: ({ row }) => {
          const lot = row.original;
          return (
            <StatusBadge
              name={lot.status_name}
              color={lot.status_color}
              isClosed={Boolean(lot.status_is_closed)}
            />
          );
        },
      },
    ];

    if (visibleSet.has("Cust_Assy_Lot")) {
      defs.push({
        id: "Cust_Assy_Lot",
        header: () => renderSortableHeader("Cust_Assy_Lot", "Cust_Assy_Lot"),
        cell: ({ row }) => {
          const val = row.original.Cust_Assy_Lot;
          if (!val) return <span className="text-muted-foreground">—</span>;
          return (
            <div className="group flex items-center gap-1">
              <span className="font-mono text-foreground">{val}</span>
              <button
                type="button"
                onClick={(e) => handleCopy(e, "Cust_Assy_Lot", val)}
                className="rounded p-0.5 text-muted-foreground opacity-60 hover:bg-accent hover:text-foreground hover:opacity-100 transition-opacity cursor-pointer"
                title="คัดลอก Cust_Assy_Lot (เลขคุยกับลูกค้า)"
              >
                <Copy className="size-3" />
              </button>
            </div>
          );
        },
      });
    }

    if (visibleSet.has("Comment")) {
      defs.push({
        id: "Comment",
        header: () => renderSortableHeader("latest_updated_at", "Comment (ล่าสุด)"),
        cell: ({ row }) => {
          const lot = row.original;
          if (!lot.latest_comment) {
            return <span className="text-muted-foreground/60">—</span>;
          }
          return (
            <div className="flex items-center gap-1.5 max-w-[230px]">
              <span className="truncate text-foreground" title={lot.latest_comment}>
                {lot.latest_comment}
              </span>
              {lot.history_count > 1 && (
                <span
                  className="inline-flex shrink-0 items-center gap-0.5 rounded bg-muted px-1 py-0.2 text-[10px] text-muted-foreground"
                  title={`มีประวัติ ${lot.history_count} รายการ`}
                >
                  <History className="size-2.5" />
                  {lot.history_count}
                </span>
              )}
            </div>
          );
        },
      });
    }

    if (visibleSet.has("PDF")) {
      defs.push({
        id: "PDF",
        header: () => <span>PDF</span>,
        cell: ({ row }) => {
          const lot = row.original;
          if (!lot.primary_attachment_id) {
            return <span className="text-muted-foreground/50">—</span>;
          }
          return (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPreviewPdf(
                  lot.primary_attachment_id!,
                  `${lot.Lot} — ${lot.primary_attachment_name || "PDF"}`
                );
              }}
              className="inline-flex items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 text-[11px] font-medium text-rose-600 hover:bg-rose-500/20 dark:text-rose-300 cursor-pointer"
              title={lot.primary_attachment_name || "เปิดดู PDF"}
            >
              <FileText className="size-3" />
              <span>PDF</span>
            </button>
          );
        },
      });
    }

    for (const col of EXTRA_EXCEL_COLUMNS) {
      if (!visibleSet.has(col.id)) continue;
      defs.push({
        id: col.id,
        header: () => renderSortableHeader(col.id, col.label),
        cell: ({ row }) => {
          const rawVal = String(row.original[col.id] ?? "");
          if (!rawVal) return <span className="text-muted-foreground/50">—</span>;

          let warningClass = "";
          if (col.id === "Holdtime") {
            const num = parseNumericValue(rawVal);
            if (num !== null) {
              if (num >= agingThresholds.holdtimeDanger) {
                warningClass = "text-rose-600 dark:text-rose-400 font-semibold";
              } else if (num >= agingThresholds.holdtimeWarn) {
                warningClass = "text-amber-600 dark:text-amber-400 font-semibold";
              }
            }
          } else if (col.id === "Aging_DC") {
            const num = parseNumericValue(rawVal);
            if (num !== null) {
              if (num >= agingThresholds.agingDcDanger) {
                warningClass = "text-rose-600 dark:text-rose-400 font-semibold";
              } else if (num >= agingThresholds.agingDcWarn) {
                warningClass = "text-amber-600 dark:text-amber-400 font-semibold";
              }
            }
          }

          return (
            <span
              className={cn(
                "block truncate",
                col.mono && "font-mono",
                col.maxW,
                warningClass
              )}
              title={rawVal}
            >
              {rawVal}
            </span>
          );
        },
      });
    }

    return defs;
  }, [
    visibleColumns,
    sortBy,
    sortDir,
    latestImportDate,
    agingThresholds,
    onPreviewPdf,
  ]);

  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const startIndex = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIndex = Math.min(page * pageSize, total);

  if (!loading && allTotal === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
        <div className="flex size-12 items-center justify-center rounded-xl border bg-card mb-4 shadow-xs">
          <FileSpreadsheet className="size-6 text-muted-foreground" />
        </div>
        <h2 className="text-base font-semibold">ยังไม่มีข้อมูล Hold Lot ในระบบ</h2>
        <p className="mt-1 max-w-md text-xs text-muted-foreground leading-relaxed">
          ลากไฟล์ Excel ประจำวันจากอีเมลเข้ามาได้เลย ระบบจะช่วยกรองเฉพาะ{" "}
          <span className="font-mono text-foreground">Cust_Code</span> และ{" "}
          <span className="font-mono text-foreground">ATTEN_DISP</span>{" "}
          ของคุณ พร้อมอัปเดต Lot เดิมข้ามวันโดยเก็บ History และ PDF ไว้ครบ
        </p>
        <Button className="mt-5 gap-2" onClick={onOpenImport}>
          <FileSpreadsheet className="size-4" />
          นำเข้าไฟล์ Excel แรกของคุณ
        </Button>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative min-h-0 flex-1 overflow-auto">
        <Table>
          <TableHeader className="sticky top-0 z-20 bg-background">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} className="hover:bg-transparent">
                {headerGroup.headers.map((header, idx) => {
                  const isStickyFirst = idx === 0;
                  const isStickySecond = idx === 1;
                  return (
                    <TableHead
                      key={header.id}
                      className={cn(
                        "bg-muted/90 backdrop-blur-xs",
                        isStickyFirst && "sticky left-0 z-30 min-w-[155px] bg-card",
                        isStickySecond &&
                          "sticky left-[155px] z-30 min-w-[138px] bg-card shadow-[2px_0_6px_-2px_rgba(0,0,0,0.2)]"
                      )}
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {loading && items.length === 0 ? (
              Array.from({ length: 10 }).map((_, i) => (
                <TableRow key={i}>
                  {columns.map((c) => (
                    <TableCell key={c.id}>
                      <div className="h-4 w-20 animate-pulse rounded bg-muted" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-40 text-center text-xs text-muted-foreground"
                >
                  ไม่พบข้อมูลที่ตรงกับเงื่อนไขในแท็บนี้
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => {
                const isSelected = row.original.id === selectedLotId;
                return (
                  <TableRow
                    key={row.original.id}
                    data-state={isSelected ? "selected" : undefined}
                    onClick={() => onSelectLot(row.original)}
                    className={cn(
                      "cursor-pointer",
                      isSelected && "bg-accent/80 hover:bg-accent"
                    )}
                  >
                    {row.getVisibleCells().map((cell, idx) => {
                      const isStickyFirst = idx === 0;
                      const isStickySecond = idx === 1;
                      return (
                        <TableCell
                          key={cell.id}
                          className={cn(
                            isStickyFirst &&
                              "sticky left-0 z-10 min-w-[155px] bg-background",
                            isStickySecond &&
                              "sticky left-[155px] z-10 min-w-[138px] bg-background shadow-[2px_0_6px_-2px_rgba(0,0,0,0.18)]",
                            isSelected &&
                              (isStickyFirst || isStickySecond) &&
                              "bg-accent"
                          )}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination Footer */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-t bg-background px-4 py-2 text-xs text-muted-foreground">
        <div className="tabular-nums">
          แสดง <span className="font-medium text-foreground">{startIndex}–{endIndex}</span> จาก{" "}
          <span className="font-medium text-foreground">{total.toLocaleString()}</span> รายการ
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="hidden sm:inline">แถวต่อหน้า</span>
            <Select
              value={String(pageSize)}
              onValueChange={(v) => onPageSizeChange(Number(v))}
            >
              <SelectTrigger size="sm" className="h-7 w-18 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="25">25</SelectItem>
                <SelectItem value="50">50</SelectItem>
                <SelectItem value="100">100</SelectItem>
                <SelectItem value="200">200</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
            >
              <ChevronLeft className="size-3.5" />
            </Button>
            <span className="px-2 tabular-nums">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="icon-sm"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
            >
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

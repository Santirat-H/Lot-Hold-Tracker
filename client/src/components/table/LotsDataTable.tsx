import { useMemo, type CSSProperties } from "react";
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
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusBadge } from "@/components/StatusBadge";
import { HoldTimeBadge } from "@/components/HoldTimeBadge";
import type { LotRecord } from "@/lib/types";
import { cn, copyToClipboard } from "@/lib/utils";

interface LotsDataTableProps {
  items: LotRecord[];
  loading: boolean;
  total: number;
  allTotal: number;
  page: number;
  pageSize: number;
  totalPages: number;
  selectedLotId: number | null;
  visibleColumns: string[];
  sortBy: string;
  sortDir: "asc" | "desc";
  onSortChange: (colId: string) => void;
  onPageChange: (page: number) => void;
  onSelectLot: (lot: LotRecord) => void;
  onPreviewPdf: (attachmentId: number, title: string) => void;
  onOpenImport: () => void;
}

const EXTRA_EXCEL_COLUMNS: Array<{
  id: keyof LotRecord;
  label: string;
  mono?: boolean;
  maxW?: string;
}> = [
  { id: "Holdtime", label: "Holdtime (วัน)", mono: true },
  { id: "Reason", label: "Reason", maxW: "max-w-[220px]" },
  { id: "Cust_Code", label: "Cust_Code", mono: true },
  { id: "ATTEN_DISP", label: "ATTEN_DISP" },
  { id: "Package_Code", label: "Package_Code", mono: true },
  { id: "Product_No", label: "Product_No", mono: true },
  { id: "Operation_Code", label: "Operation_Code", mono: true },
  { id: "Qtyin", label: "Qtyin", mono: true },
  { id: "Holddate", label: "Holddate", mono: true },
  { id: "Aging_DC", label: "Aging_DC", mono: true },
  { id: "Cum_CYC", label: "Cum_CYC", mono: true },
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

/**
 * Generates a modern monochromatic stepped pink shade from deep berry-pink (left)
 * to soft blush-pink (right), preserving crisp white text readability across all columns.
 */
function getPinkHeaderStyle(colIndex: number, totalCols: number): CSSProperties {
  const t = totalCols <= 1 ? 0 : colIndex / (totalCols - 1);
  const hue = 336 + t * 8; // 336 -> 344 (pure modern rose-pink family)
  const sat = 66 + t * 8; // 66% -> 74%
  const lightTop = 34 + t * 26; // 34% (deep pink) -> 60% (soft pink)
  const lightBottom = Math.max(28, lightTop - 4);
  return {
    background: `linear-gradient(180deg, hsl(${hue.toFixed(1)} ${sat.toFixed(1)}% ${lightTop.toFixed(1)}%) 0%, hsl(${hue.toFixed(1)} ${sat.toFixed(1)}% ${lightBottom.toFixed(1)}%) 100%)`,
    boxShadow:
      colIndex > 0 ? "inset 1px 0 0 rgba(255, 255, 255, 0.16)" : undefined,
    textShadow: "0 1px 1px rgba(0, 0, 0, 0.16)",
  };
}

export function LotsDataTable({
  items,
  loading,
  total,
  allTotal,
  page,
  pageSize,
  totalPages,
  selectedLotId,
  visibleColumns,
  sortBy,
  sortDir,
  onSortChange,
  onPageChange,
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
    if (sortBy !== colId) return <ArrowUpDown className="size-3.5 text-white/60" />;
    return sortDir === "asc" ? (
      <ArrowUp className="size-3.5 text-white" />
    ) : (
      <ArrowDown className="size-3.5 text-white" />
    );
  };

  const renderSortableHeader = (colId: string, label: string) => (
    <button
      type="button"
      onClick={() => onSortChange(colId)}
      className="inline-flex items-center gap-1.5 text-white/95 hover:text-white cursor-pointer"
    >
      <span>{label}</span>
      {renderSortIcon(colId)}
    </button>
  );

  const columns = useMemo<ColumnDef<LotRecord>[]>(() => {
    const visibleSet = new Set(visibleColumns);

    const defs: ColumnDef<LotRecord>[] = [
      {
        id: "Lot",
        header: () => renderSortableHeader("Lot", "Lot"),
        cell: ({ row }) => {
          const lot = row.original;
          return (
            <div className="group flex items-center gap-2">
              <span className="font-mono font-medium text-foreground">
                {lot.Lot}
              </span>
              <button
                type="button"
                onClick={(e) => handleCopy(e, "Lot", lot.Lot)}
                className="opacity-0 group-hover:opacity-100 rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground transition-opacity cursor-pointer"
                title="คัดลอกเลข Lot"
              >
                <Copy className="size-3.5" />
              </button>
            </div>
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
          if (!val) return <span className="text-muted-foreground/50">—</span>;
          return (
            <div className="group flex items-center gap-1.5">
              <span className="font-mono text-foreground">{val}</span>
              <button
                type="button"
                onClick={(e) => handleCopy(e, "Cust_Assy_Lot", val)}
                className="opacity-0 group-hover:opacity-100 rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground transition-opacity cursor-pointer"
                title="คัดลอก Cust_Assy_Lot"
              >
                <Copy className="size-3.5" />
              </button>
            </div>
          );
        },
      });
    }

    defs.push({
      id: "Status",
      header: () => renderSortableHeader("status_name", "Status"),
      cell: ({ row }) => (
        <StatusBadge
          name={row.original.status_name}
          color={row.original.status_color}
        />
      ),
    });

    if (visibleSet.has("Comment")) {
      defs.push({
        id: "Comment",
        header: () => renderSortableHeader("latest_updated_at", "Comment ล่าสุด"),
        cell: ({ row }) => {
          const comment = row.original.latest_comment;
          if (!comment) return <span className="text-muted-foreground/50">—</span>;
          return (
            <span
              className="block max-w-[280px] truncate text-foreground"
              title={comment}
            >
              {comment}
            </span>
          );
        },
      });
    }

    for (const col of EXTRA_EXCEL_COLUMNS) {
      if (!visibleSet.has(col.id)) continue;

      if (col.id === "Holdtime") {
        defs.push({
          id: "Holdtime",
          header: () => renderSortableHeader("Holdtime", "Holdtime (วัน)"),
          cell: ({ row }) => <HoldTimeBadge value={row.original.Holdtime} />,
        });
        continue;
      }

      defs.push({
        id: col.id,
        header: () => renderSortableHeader(col.id, col.label),
        cell: ({ row }) => {
          const rawVal = String(row.original[col.id] ?? "");
          if (!rawVal) return <span className="text-muted-foreground/50">—</span>;
          return (
            <span
              className={cn(
                "block truncate text-muted-foreground",
                col.mono && "font-mono text-foreground",
                col.maxW
              )}
              title={rawVal}
            >
              {rawVal}
            </span>
          );
        },
      });
    }

    if (visibleSet.has("PDF")) {
      defs.push({
        id: "PDF",
        header: () => <span className="text-white/95">PDF</span>,
        cell: ({ row }) => {
          const lot = row.original;
          if (!lot.primary_attachment_id) {
            return <span className="text-muted-foreground/40">—</span>;
          }
          return (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                onPreviewPdf(
                  lot.primary_attachment_id!,
                  `${lot.Lot} — ${lot.primary_attachment_name || "PDF"}`
                );
              }}
              className="h-7 gap-1.5 px-2.5 text-xs"
            >
              <FileText className="size-3.5 text-rose-500" />
              <span>PDF</span>
            </Button>
          );
        },
      });
    }

    return defs;
  }, [visibleColumns, sortBy, sortDir, onPreviewPdf]);

  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const startIndex = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIndex = Math.min(page * pageSize, total);

  if (!loading && allTotal === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed bg-card/30 p-12 text-center">
        <div className="mb-4 flex size-12 items-center justify-center rounded-xl border bg-background">
          <FileSpreadsheet className="size-6 text-muted-foreground" />
        </div>
        <h2 className="text-base font-semibold">ยังไม่มีข้อมูลในตาราง</h2>
        <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
          เริ่มต้นด้วยการนำเข้าไฟล์ Excel ข้อมูลเก่าหรือไฟล์รายวันเข้ามาได้เลย
        </p>
        <Button className="mt-6 h-10 gap-2 px-5" onClick={onOpenImport}>
          <FileSpreadsheet className="size-4" />
          นำเข้าไฟล์ Excel
        </Button>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border bg-card/30">
      <div className="relative min-h-0 flex-1 overflow-auto">
        <Table>
          <TableHeader className="sticky top-0 z-10">
            {table.getHeaderGroups().map((headerGroup) => {
              const totalCols = headerGroup.headers.length;
              return (
                <TableRow key={headerGroup.id} className="hover:bg-transparent">
                  {headerGroup.headers.map((header, idx) => (
                    <TableHead
                      key={header.id}
                      style={getPinkHeaderStyle(idx, totalCols)}
                      className="h-12 border-b-0 text-xs font-semibold tracking-wide text-white"
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                    </TableHead>
                  ))}
                </TableRow>
              );
            })}
          </TableHeader>
          <TableBody>
            {loading && items.length === 0 ? (
              Array.from({ length: 8 }).map((_, i) => (
                <TableRow key={i}>
                  {columns.map((c) => (
                    <TableCell key={c.id}>
                      <div className="h-4 w-24 animate-pulse rounded bg-muted" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-48 text-center text-sm text-muted-foreground"
                >
                  ไม่พบรายการที่ตรงกับเงื่อนไข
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
                      isSelected && "bg-accent/70 hover:bg-accent"
                    )}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Clean Pagination */}
      <div className="flex shrink-0 items-center justify-between border-t bg-background/80 px-4 py-3 text-sm text-muted-foreground">
        <div className="tabular-nums">
          แสดง <span className="font-medium text-foreground">{startIndex}–{endIndex}</span> จาก{" "}
          <span className="font-medium text-foreground">{total.toLocaleString()}</span> รายการ
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-9 gap-1 px-3"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            <ChevronLeft className="size-4" />
            <span>ก่อนหน้า</span>
          </Button>
          <span className="px-2 text-sm tabular-nums">
            {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="h-9 gap-1 px-3"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
          >
            <span>ถัดไป</span>
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

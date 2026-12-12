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
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderPlus,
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
import type { AttachmentKind, LotRecord } from "@/lib/types";
import { cn, copyToClipboard, parseNumericValue } from "@/lib/utils";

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
  onPreviewFile: (
    lotId: number,
    lotNo: string,
    attachmentId: number,
    kind: AttachmentKind
  ) => void;
  onOpenImport: () => void;
  folderName?: string | null;
  onAddLotToFolder?: () => void;
}

const CENTERED_COLUMNS = new Set(["Status", "Holdtime", "PDF", "HTML", "Excel"]);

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
 * Starts at exact #FFC9D7 (rgb 255, 201, 215) on the leftmost column
 * and steps smoothly lighter toward #FFF4F7 (rgb 255, 244, 247) to the right.
 */
function getPinkHeaderStyle(colIndex: number, totalCols: number): CSSProperties {
  const t = totalCols <= 1 ? 0 : colIndex / (totalCols - 1);
  const r = 255;
  const g = Math.round(201 + t * (244 - 201));
  const b = Math.round(215 + t * (247 - 215));
  return {
    backgroundColor: `rgb(${r}, ${g}, ${b})`,
    boxShadow:
      colIndex > 0 ? "inset 1px 0 0 rgba(190, 24, 93, 0.11)" : undefined,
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
  onPreviewFile,
  onOpenImport,
  folderName,
  onAddLotToFolder,
}: LotsDataTableProps) {
  const handleCopy = async (e: React.MouseEvent, label: string, value: string) => {
    e.stopPropagation();
    if (!value) return;
    const ok = await copyToClipboard(value);
    if (ok) toast.success(`คัดลอก ${label}: ${value}`);
  };

  // Compute uniform Holdtime badge width fitted tightly to the largest/widest value currently shown
  const holdTimeFixedChars = useMemo(() => {
    let maxVal = -Infinity;
    let maxValLen = 0;
    let maxStrLen = 0;

    for (const item of items) {
      const raw = (item.Holdtime ?? "").trim();
      if (!raw) continue;
      if (raw.length > maxStrLen) maxStrLen = raw.length;
      const n = parseNumericValue(raw);
      if (n !== null && n > maxVal) {
        maxVal = n;
        maxValLen = raw.length;
      }
    }

    const chars = Math.max(maxValLen, maxStrLen);
    return chars > 0 ? chars : undefined;
  }, [items]);

  const renderSortIcon = (colId: string) => {
    if (sortBy !== colId) return <ArrowUpDown className="size-3.5 text-[#5c2336]/55" />;
    return sortDir === "asc" ? (
      <ArrowUp className="size-3.5 text-[#3b1522]" />
    ) : (
      <ArrowDown className="size-3.5 text-[#3b1522]" />
    );
  };

  const renderSortableHeader = (colId: string, label: string, centered = false) => (
    <button
      type="button"
      onClick={() => onSortChange(colId)}
      className={cn(
        "inline-flex items-center gap-1.5 text-[#3b1522] hover:text-[#1f0911] cursor-pointer",
        centered && "justify-center w-full"
      )}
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
      header: () => renderSortableHeader("status_name", "Status", true),
      cell: ({ row }) => (
        <div className="flex justify-center">
          <StatusBadge
            name={row.original.status_name}
            color={row.original.status_color}
          />
        </div>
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
          header: () => renderSortableHeader("Holdtime", "Holdtime (วัน)", true),
          cell: ({ row }) => (
            <div className="flex justify-center">
              <HoldTimeBadge
                value={row.original.Holdtime}
                fixedWidthChars={holdTimeFixedChars}
              />
            </div>
          ),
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
        header: () => (
          <div className="w-full text-center text-[#3b1522]">PDF</div>
        ),
        cell: ({ row }) => {
          const lot = row.original;
          const id = lot.pdf_attachment_id ?? lot.primary_attachment_id;
          const name = lot.pdf_attachment_name ?? lot.primary_attachment_name;
          if (!id) {
            return (
              <div className="text-center text-muted-foreground/40">—</div>
            );
          }
          return (
            <div className="flex justify-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  onPreviewFile(lot.id, lot.Lot, id, "pdf");
                }}
                className="h-7 gap-1.5 px-2.5 text-xs"
                title={name || "เปิดดู PDF"}
              >
                <FileText className="size-3.5 text-rose-500" />
                <span>PDF</span>
              </Button>
            </div>
          );
        },
      });
    }

    if (visibleSet.has("HTML")) {
      defs.push({
        id: "HTML",
        header: () => (
          <div className="w-full text-center text-[#3b1522]">HTML</div>
        ),
        cell: ({ row }) => {
          const lot = row.original;
          if (!lot.html_attachment_id) {
            return (
              <div className="text-center text-muted-foreground/40">—</div>
            );
          }
          const cnt = lot.html_attachment_count ?? 1;
          return (
            <div className="flex justify-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  onPreviewFile(lot.id, lot.Lot, lot.html_attachment_id!, "html");
                }}
                className="h-7 gap-1.5 px-2.5 text-xs"
                title={
                  cnt > 1
                    ? `${cnt} ไฟล์ HTML (คลิกเพื่อดูและสลับไฟล์)`
                    : lot.html_attachment_name || "เปิดดู HTML"
                }
              >
                <FileCode2 className="size-3.5 text-sky-500" />
                <span>{cnt > 1 ? `HTML (${cnt})` : "HTML"}</span>
              </Button>
            </div>
          );
        },
      });
    }

    if (visibleSet.has("Excel")) {
      defs.push({
        id: "Excel",
        header: () => (
          <div className="w-full text-center text-[#3b1522]">Excel</div>
        ),
        cell: ({ row }) => {
          const lot = row.original;
          if (!lot.excel_attachment_id) {
            return (
              <div className="text-center text-muted-foreground/40">—</div>
            );
          }
          const cnt = lot.excel_attachment_count ?? 1;
          return (
            <div className="flex justify-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  onPreviewFile(lot.id, lot.Lot, lot.excel_attachment_id!, "excel");
                }}
                className="h-7 gap-1.5 px-2.5 text-xs"
                title={
                  cnt > 1
                    ? `${cnt} ไฟล์ Excel (คลิกเพื่อดูและสลับไฟล์)`
                    : lot.excel_attachment_name || "เปิดดู Excel"
                }
              >
                <FileSpreadsheet className="size-3.5 text-emerald-500" />
                <span>{cnt > 1 ? `Excel (${cnt})` : "Excel"}</span>
              </Button>
            </div>
          );
        },
      });
    }

    return defs;
  }, [visibleColumns, sortBy, sortDir, onPreviewFile, holdTimeFixedChars]);

  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const startIndex = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIndex = Math.min(page * pageSize, total);

  if (!loading && allTotal === 0) {
    if (folderName) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed bg-card/30 p-12 text-center">
          <div className="mb-4 flex size-12 items-center justify-center rounded-xl border bg-background">
            <FolderPlus className="size-6 text-pink-400" />
          </div>
          <h2 className="text-base font-semibold">
            ยังไม่มี Lot ใน "{folderName}"
          </h2>
          <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
            กดปุ่มเพิ่ม Lot เพื่อเลือก Lot จากตารางหลักเข้ามาจัดกลุ่มติดตามใน Folder นี้
          </p>
          {onAddLotToFolder && (
            <Button className="mt-6 h-10 gap-2 px-5" onClick={onAddLotToFolder}>
              <FolderPlus className="size-4" />
              เพิ่ม Lot เข้า Folder
            </Button>
          )}
        </div>
      );
    }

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
                  {headerGroup.headers.map((header, idx) => {
                    const isCentered = CENTERED_COLUMNS.has(header.column.id);
                    return (
                      <TableHead
                        key={header.id}
                        style={getPinkHeaderStyle(idx, totalCols)}
                        className={cn(
                          "h-12 border-b border-[#f0b4c4] text-xs font-semibold tracking-wide text-[#3b1522]",
                          isCentered && "text-center"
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
                    {row.getVisibleCells().map((cell) => {
                      const isCentered = CENTERED_COLUMNS.has(cell.column.id);
                      return (
                        <TableCell
                          key={cell.id}
                          className={cn(isCentered && "text-center")}
                        >
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext()
                          )}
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

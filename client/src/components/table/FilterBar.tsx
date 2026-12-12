import {
  CalendarDays,
  ChevronDown,
  Columns3,
  FileText,
  Filter,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { ALL_TOGGLEABLE_COLUMNS, type StatusRecord } from "@/lib/types";
import { getStatusColor } from "@/lib/colors";
import { cn } from "@/lib/utils";

interface FilterBarProps {
  statuses: StatusRecord[];
  custCodeFacets: string[];
  attenDispFacets: string[];
  selectedStatusIds: string[];
  onSelectedStatusIdsChange: (ids: string[]) => void;
  selectedCustCodes: string[];
  onSelectedCustCodesChange: (vals: string[]) => void;
  selectedAttenDisps: string[];
  onSelectedAttenDispsChange: (vals: string[]) => void;
  hasPdf: "all" | "yes" | "no";
  onHasPdfChange: (v: "all" | "yes" | "no") => void;
  dateField: "first_seen_date" | "last_seen_date" | "Holddate";
  onDateFieldChange: (v: "first_seen_date" | "last_seen_date" | "Holddate") => void;
  dateFrom: string;
  dateTo: string;
  onDateRangeChange: (from: string, to: string) => void;
  visibleColumns: string[];
  onToggleColumn: (colId: string) => void;
  onResetColumns: () => void;
  onResetAllFilters: () => void;
  hasActiveFilters: boolean;
  totalMatching: number;
}

function toggleValue(list: string[], value: string): string[] {
  return list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value];
}

function getTodayStr(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getOffsetDateStr(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getMonthStartStr(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
}

export function FilterBar({
  statuses,
  custCodeFacets,
  attenDispFacets,
  selectedStatusIds,
  onSelectedStatusIdsChange,
  selectedCustCodes,
  onSelectedCustCodesChange,
  selectedAttenDisps,
  onSelectedAttenDispsChange,
  hasPdf,
  onHasPdfChange,
  dateField,
  onDateFieldChange,
  dateFrom,
  dateTo,
  onDateRangeChange,
  visibleColumns,
  onToggleColumn,
  onResetColumns,
  onResetAllFilters,
  hasActiveFilters,
  totalMatching,
}: FilterBarProps) {
  const hasDateFilter = Boolean(dateFrom || dateTo);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/20 px-4 py-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {/* Status multi-select */}
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="xs" className="h-7 gap-1.5 border-dashed">
              <Filter className="size-3" />
              <span>Status</span>
              {selectedStatusIds.length > 0 && (
                <Badge variant="secondary" className="px-1 py-0 text-[10px]">
                  {selectedStatusIds.length}
                </Badge>
              )}
              <ChevronDown className="size-3 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-60 p-2" align="start">
            <div className="mb-1.5 flex items-center justify-between px-1">
              <span className="text-xs font-semibold">กรองตาม Status</span>
              {selectedStatusIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSelectedStatusIdsChange([])}
                  className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  ล้าง
                </button>
              )}
            </div>
            <div className="max-h-64 space-y-1 overflow-y-auto">
              <label className="flex cursor-pointer items-center gap-2 rounded-sm px-1.5 py-1 text-xs hover:bg-accent">
                <Checkbox
                  checked={selectedStatusIds.includes("none")}
                  onCheckedChange={() =>
                    onSelectedStatusIdsChange(toggleValue(selectedStatusIds, "none"))
                  }
                />
                <span className="size-2 rounded-full border border-dashed border-muted-foreground" />
                <span className="text-muted-foreground">ยังไม่ลงสถานะ (Blank)</span>
              </label>
              <Separator className="my-1" />
              {statuses.map((st) => {
                const palette = getStatusColor(st.color);
                const idStr = String(st.id);
                return (
                  <label
                    key={st.id}
                    className="flex cursor-pointer items-center gap-2 rounded-sm px-1.5 py-1 text-xs hover:bg-accent"
                  >
                    <Checkbox
                      checked={selectedStatusIds.includes(idStr)}
                      onCheckedChange={() =>
                        onSelectedStatusIdsChange(
                          toggleValue(selectedStatusIds, idStr)
                        )
                      }
                    />
                    <span className={cn("size-2 rounded-full", palette.dot)} />
                    <span className="flex-1 truncate">{st.name}</span>
                  </label>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>

        {/* Cust_Code multi-select */}
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="xs" className="h-7 gap-1.5 border-dashed">
              <span>Cust_Code</span>
              {selectedCustCodes.length > 0 && (
                <Badge variant="secondary" className="px-1 py-0 text-[10px]">
                  {selectedCustCodes.length}
                </Badge>
              )}
              <ChevronDown className="size-3 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-56 p-2" align="start">
            <div className="mb-1.5 flex items-center justify-between px-1">
              <span className="text-xs font-semibold">Cust_Code</span>
              {selectedCustCodes.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSelectedCustCodesChange([])}
                  className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  ล้าง
                </button>
              )}
            </div>
            {custCodeFacets.length === 0 ? (
              <p className="px-1 py-2 text-xs text-muted-foreground">ยังไม่มีข้อมูล</p>
            ) : (
              <div className="max-h-60 space-y-1 overflow-y-auto">
                {custCodeFacets.map((code) => (
                  <label
                    key={code}
                    className="flex cursor-pointer items-center gap-2 rounded-sm px-1.5 py-1 text-xs hover:bg-accent"
                  >
                    <Checkbox
                      checked={selectedCustCodes.includes(code)}
                      onCheckedChange={() =>
                        onSelectedCustCodesChange(toggleValue(selectedCustCodes, code))
                      }
                    />
                    <span className="truncate font-mono">{code}</span>
                  </label>
                ))}
              </div>
            )}
          </PopoverContent>
        </Popover>

        {/* ATTEN_DISP multi-select */}
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="xs" className="h-7 gap-1.5 border-dashed">
              <span>ATTEN_DISP</span>
              {selectedAttenDisps.length > 0 && (
                <Badge variant="secondary" className="px-1 py-0 text-[10px]">
                  {selectedAttenDisps.length}
                </Badge>
              )}
              <ChevronDown className="size-3 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-60 p-2" align="start">
            <div className="mb-1.5 flex items-center justify-between px-1">
              <span className="text-xs font-semibold">ATTEN_DISP</span>
              {selectedAttenDisps.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSelectedAttenDispsChange([])}
                  className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  ล้าง
                </button>
              )}
            </div>
            {attenDispFacets.length === 0 ? (
              <p className="px-1 py-2 text-xs text-muted-foreground">ยังไม่มีข้อมูล</p>
            ) : (
              <div className="max-h-60 space-y-1 overflow-y-auto">
                {attenDispFacets.map((val) => (
                  <label
                    key={val}
                    className="flex cursor-pointer items-center gap-2 rounded-sm px-1.5 py-1 text-xs hover:bg-accent"
                  >
                    <Checkbox
                      checked={selectedAttenDisps.includes(val)}
                      onCheckedChange={() =>
                        onSelectedAttenDispsChange(toggleValue(selectedAttenDisps, val))
                      }
                    />
                    <span className="truncate">{val}</span>
                  </label>
                ))}
              </div>
            )}
          </PopoverContent>
        </Popover>

        {/* Date range filter */}
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="xs" className="h-7 gap-1.5 border-dashed">
              <CalendarDays className="size-3" />
              <span>
                {hasDateFilter
                  ? `${dateFrom || "..."} → ${dateTo || "..."}`
                  : "ช่วงวันที่"}
              </span>
              <ChevronDown className="size-3 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-72 space-y-3 p-3" align="start">
            <div className="space-y-1.5">
              <Label className="text-xs">กรองตามคอลัมน์วันที่</Label>
              <Select
                value={dateField}
                onValueChange={(v) =>
                  onDateFieldChange(v as "first_seen_date" | "last_seen_date" | "Holddate")
                }
              >
                <SelectTrigger size="sm" className="w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="first_seen_date">วันที่นำเข้าครั้งแรก</SelectItem>
                  <SelectItem value="last_seen_date">พบในไฟล์ล่าสุด</SelectItem>
                  <SelectItem value="Holddate">Holddate (จาก Excel)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">ตั้งแต่</Label>
                <Input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => onDateRangeChange(e.target.value, dateTo)}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">ถึง</Label>
                <Input
                  type="date"
                  value={dateTo}
                  onChange={(e) => onDateRangeChange(dateFrom, e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1">
              <Button
                variant="secondary"
                size="xs"
                onClick={() => {
                  const t = getTodayStr();
                  onDateRangeChange(t, t);
                }}
              >
                วันนี้
              </Button>
              <Button
                variant="secondary"
                size="xs"
                onClick={() => onDateRangeChange(getOffsetDateStr(6), getTodayStr())}
              >
                7 วันล่าสุด
              </Button>
              <Button
                variant="secondary"
                size="xs"
                onClick={() => onDateRangeChange(getMonthStartStr(), getTodayStr())}
              >
                เดือนนี้
              </Button>
              {hasDateFilter && (
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => onDateRangeChange("", "")}
                >
                  ล้าง
                </Button>
              )}
            </div>
          </PopoverContent>
        </Popover>

        {/* PDF filter */}
        <Select
          value={hasPdf}
          onValueChange={(v) => onHasPdfChange(v as "all" | "yes" | "no")}
        >
          <SelectTrigger size="sm" className="h-7 gap-1.5 border-dashed text-xs px-2">
            <FileText className="size-3" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">PDF: ทั้งหมด</SelectItem>
            <SelectItem value="yes">มีไฟล์ PDF</SelectItem>
            <SelectItem value="no">ยังไม่มี PDF</SelectItem>
          </SelectContent>
        </Select>

        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="xs"
            onClick={onResetAllFilters}
            className="h-7 gap-1 text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="size-3" />
            <span>ล้างตัวกรอง</span>
          </Button>
        )}
      </div>

      {/* Right side: Result count & Column visibility */}
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground tabular-nums">
          {totalMatching.toLocaleString()} รายการ
        </span>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="xs" className="h-7 gap-1.5">
              <Columns3 className="size-3.5" />
              <span>Columns</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>เลือกคอลัมน์ที่แสดง (Lot & Status ล็อกไว้)</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <div className="max-h-72 overflow-y-auto">
              {ALL_TOGGLEABLE_COLUMNS.map((col) => (
                <DropdownMenuCheckboxItem
                  key={col.id}
                  checked={visibleColumns.includes(col.id)}
                  onCheckedChange={() => onToggleColumn(col.id)}
                  onSelect={(e) => e.preventDefault()}
                  className="text-xs"
                >
                  {col.label}
                </DropdownMenuCheckboxItem>
              ))}
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onResetColumns} className="text-xs justify-center">
              รีเซ็ตคอลัมน์เริ่มต้น
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

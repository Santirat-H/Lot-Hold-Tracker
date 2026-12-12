import { useMemo } from "react";
import {
  ChevronDown,
  Clock,
  Columns3,
  Filter,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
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
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { CommentFilterDropdown } from "@/components/table/CommentFilterDropdown";
import {
  ALL_TOGGLEABLE_COLUMNS,
  type CommentFacet,
  type HoldTimeTier,
  type QuickTabId,
  type StatusRecord,
} from "@/lib/types";
import { getStatusColor } from "@/lib/colors";
import { cn } from "@/lib/utils";

interface TableToolbarProps {
  activeTab: QuickTabId;
  onTabChange: (tab: QuickTabId) => void;
  counts: Record<QuickTabId, number>;
  search: string;
  onSearchChange: (val: string) => void;
  statuses: StatusRecord[];
  selectedStatusIds: string[];
  onSelectedStatusIdsChange: (vals: string[]) => void;
  commentFacets: CommentFacet[];
  selectedComments: string[];
  onSelectedCommentsChange: (vals: string[]) => void;
  holdTimeCounts: Record<HoldTimeTier, number>;
  selectedHoldTimeTiers: HoldTimeTier[];
  onSelectedHoldTimeTiersChange: (vals: HoldTimeTier[]) => void;
  visibleColumns: string[];
  onToggleColumn: (colId: string) => void;
  onResetColumns: () => void;
  onResetFilters: () => void;
}

const SIMPLE_TABS: Array<{ id: QuickTabId; label: string }> = [
  { id: "blank", label: "ยังไม่ลงสถานะ" },
  { id: "active", label: "กำลังติดตาม" },
  { id: "all", label: "ทั้งหมด" },
];

const HOLD_TIME_TIER_OPTIONS: Array<{
  id: HoldTimeTier;
  label: string;
  range: string;
  dot: string;
}> = [
  { id: "red", label: "สีแดง", range: "≥ 15 วัน", dot: "bg-red-500" },
  { id: "orange", label: "สีส้ม", range: "7 – 14.9 วัน", dot: "bg-orange-500" },
  { id: "yellow", label: "สีเหลือง", range: "3 – 6.9 วัน", dot: "bg-yellow-500" },
  { id: "green", label: "สีเขียว", range: "< 3 วัน", dot: "bg-emerald-500" },
];

export function TableToolbar({
  activeTab,
  onTabChange,
  counts,
  search,
  onSearchChange,
  statuses,
  selectedStatusIds,
  onSelectedStatusIdsChange,
  commentFacets,
  selectedComments,
  onSelectedCommentsChange,
  holdTimeCounts,
  selectedHoldTimeTiers,
  onSelectedHoldTimeTiersChange,
  visibleColumns,
  onToggleColumn,
  onResetColumns,
  onResetFilters,
}: TableToolbarProps) {
  const statusSet = useMemo(() => new Set(selectedStatusIds), [selectedStatusIds]);
  const holdSet = useMemo(
    () => new Set(selectedHoldTimeTiers),
    [selectedHoldTimeTiers]
  );

  const toggleStatus = (idStr: string) => {
    if (statusSet.has(idStr)) {
      onSelectedStatusIdsChange(selectedStatusIds.filter((s) => s !== idStr));
    } else {
      onSelectedStatusIdsChange([...selectedStatusIds, idStr]);
    }
  };

  const toggleHoldTier = (tier: HoldTimeTier) => {
    if (holdSet.has(tier)) {
      onSelectedHoldTimeTiersChange(
        selectedHoldTimeTiers.filter((t) => t !== tier)
      );
    } else {
      onSelectedHoldTimeTiersChange([...selectedHoldTimeTiers, tier]);
    }
  };

  const hasFilters =
    Boolean(search.trim()) ||
    selectedComments.length > 0 ||
    selectedStatusIds.length > 0 ||
    selectedHoldTimeTiers.length > 0;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {/* Left: Clean 3-tab switcher */}
      <div className="inline-flex items-center rounded-lg bg-muted p-1">
        {SIMPLE_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          const count = counts[tab.id] ?? 0;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={cn(
                "inline-flex h-8 items-center gap-2 rounded-md px-3.5 text-sm font-medium transition-all cursor-pointer",
                isActive
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  "text-xs tabular-nums",
                  isActive ? "text-foreground/75" : "text-muted-foreground/80"
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Top-Right Controls: Search + Comment + Hold Time + Status + Columns */}
      <div className="flex flex-1 flex-wrap items-center justify-end gap-2 min-w-[280px]">
        {/* Search Box */}
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ค้นหา Lot, Cust_Assy_Lot, Reason..."
            className="h-9 pl-9 pr-9 text-sm"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label="ล้างคำค้นหา"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        {/* Searchable Multi-Select Comment Filter Dropdown */}
        <CommentFilterDropdown
          options={commentFacets}
          selected={selectedComments}
          onChange={onSelectedCommentsChange}
        />

        {/* Multi-Select Hold Time Color-Tier Filter */}
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              className={cn(
                "h-9 gap-2 px-3.5 text-sm font-normal",
                selectedHoldTimeTiers.length > 0 &&
                  "border-pink-400/70 bg-pink-500/5"
              )}
            >
              <Clock className="size-4 text-muted-foreground" />
              <span>Hold Time</span>
              {selectedHoldTimeTiers.length > 0 && (
                <Badge
                  variant="secondary"
                  className="rounded-full bg-pink-500/20 px-2 py-0 text-xs font-semibold text-pink-600 dark:text-pink-300"
                >
                  {selectedHoldTimeTiers.length}
                </Badge>
              )}
              <ChevronDown className="size-4 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-64 p-2.5">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-muted-foreground">
                กรอง Hold Time ตามสี
              </span>
              {selectedHoldTimeTiers.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSelectedHoldTimeTiersChange([])}
                  className="text-xs text-rose-500 hover:underline cursor-pointer"
                >
                  ล้างทั้งหมด
                </button>
              )}
            </div>
            <div className="space-y-0.5">
              {HOLD_TIME_TIER_OPTIONS.map((opt) => (
                <label
                  key={opt.id}
                  className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-sm hover:bg-accent"
                >
                  <Checkbox
                    checked={holdSet.has(opt.id)}
                    onCheckedChange={() => toggleHoldTier(opt.id)}
                  />
                  <span className={cn("size-2.5 rounded-full shrink-0", opt.dot)} />
                  <span className="flex-1">
                    {opt.label}{" "}
                    <span className="text-xs text-muted-foreground">
                      ({opt.range})
                    </span>
                  </span>
                  <span className="rounded bg-muted px-1.5 py-0.5 text-xs tabular-nums text-muted-foreground">
                    {holdTimeCounts[opt.id] ?? 0}
                  </span>
                </label>
              ))}
            </div>
          </PopoverContent>
        </Popover>

        {/* Status Filter Box */}
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              className={cn(
                "h-9 gap-2 px-3.5 text-sm font-normal",
                selectedStatusIds.length > 0 && "border-pink-400/70 bg-pink-500/5"
              )}
            >
              <Filter className="size-4 text-muted-foreground" />
              <span>Status</span>
              {selectedStatusIds.length > 0 && (
                <Badge
                  variant="secondary"
                  className="rounded-full bg-pink-500/20 px-2 py-0 text-xs font-semibold text-pink-600 dark:text-pink-300"
                >
                  {selectedStatusIds.length}
                </Badge>
              )}
              <ChevronDown className="size-4 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-64 p-2.5">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-muted-foreground">
                กรองตาม Status
              </span>
              {selectedStatusIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSelectedStatusIdsChange([])}
                  className="text-xs text-rose-500 hover:underline cursor-pointer"
                >
                  ล้างทั้งหมด
                </button>
              )}
            </div>
            <div className="max-h-72 space-y-0.5 overflow-y-auto">
              <label className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
                <Checkbox
                  checked={statusSet.has("none")}
                  onCheckedChange={() => toggleStatus("none")}
                />
                <span className="size-2 rounded-full border border-dashed border-muted-foreground" />
                <span className="text-muted-foreground">ยังไม่ลงสถานะ</span>
              </label>
              <Separator className="my-1" />
              {statuses.map((st) => {
                const palette = getStatusColor(st.color);
                const idStr = String(st.id);
                return (
                  <label
                    key={st.id}
                    className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
                  >
                    <Checkbox
                      checked={statusSet.has(idStr)}
                      onCheckedChange={() => toggleStatus(idStr)}
                    />
                    <span
                      className={cn("size-2.5 rounded-full shrink-0", palette.dot)}
                    />
                    <span className="flex-1 truncate">{st.name}</span>
                  </label>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>

        {/* Columns selector */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              className="h-9 gap-2 px-3.5 text-sm font-normal"
            >
              <Columns3 className="size-4 text-muted-foreground" />
              <span>คอลัมน์</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel>เลือกคอลัมน์ที่แสดง</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <div className="max-h-72 overflow-y-auto">
              {ALL_TOGGLEABLE_COLUMNS.map((col) => (
                <DropdownMenuCheckboxItem
                  key={col.id}
                  checked={visibleColumns.includes(col.id)}
                  onCheckedChange={() => onToggleColumn(col.id)}
                  onSelect={(e) => e.preventDefault()}
                  className="text-sm"
                >
                  {col.label}
                </DropdownMenuCheckboxItem>
              ))}
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={onResetColumns}
              className="justify-center text-sm"
            >
              รีเซ็ตคอลัมน์เริ่มต้น
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onResetFilters}
            className="h-9 gap-1.5 px-2.5 text-muted-foreground hover:text-foreground"
            title="ล้างตัวกรองทั้งหมด"
          >
            <RotateCcw className="size-4" />
          </Button>
        )}
      </div>
    </div>
  );
}

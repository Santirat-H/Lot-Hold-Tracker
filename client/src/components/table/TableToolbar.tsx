import { Columns3, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ALL_TOGGLEABLE_COLUMNS, type QuickTabId, type StatusRecord } from "@/lib/types";
import { getStatusColor } from "@/lib/colors";
import { cn } from "@/lib/utils";

interface TableToolbarProps {
  activeTab: QuickTabId;
  onTabChange: (tab: QuickTabId) => void;
  counts: Record<QuickTabId, number>;
  search: string;
  onSearchChange: (val: string) => void;
  statuses: StatusRecord[];
  selectedStatusId: string;
  onSelectedStatusIdChange: (val: string) => void;
  visibleColumns: string[];
  onToggleColumn: (colId: string) => void;
  onResetColumns: () => void;
}

const SIMPLE_TABS: Array<{ id: QuickTabId; label: string }> = [
  { id: "blank", label: "ยังไม่ลงสถานะ" },
  { id: "active", label: "กำลังติดตาม" },
  { id: "all", label: "ทั้งหมด" },
];

export function TableToolbar({
  activeTab,
  onTabChange,
  counts,
  search,
  onSearchChange,
  statuses,
  selectedStatusId,
  onSelectedStatusIdChange,
  visibleColumns,
  onToggleColumn,
  onResetColumns,
}: TableToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {/* Clean 3-tab switcher */}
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

      {/* Right controls: Search + Status filter + Columns */}
      <div className="flex flex-1 flex-wrap items-center justify-end gap-2.5 min-w-[260px]">
        <div className="relative w-full max-w-sm">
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

        {activeTab !== "blank" && (
          <Select
            value={selectedStatusId || "__all__"}
            onValueChange={(v) =>
              onSelectedStatusIdChange(v === "__all__" ? "" : v)
            }
          >
            <SelectTrigger className="h-9 w-[170px] text-sm">
              <SelectValue placeholder="ทุกสถานะ" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">ทุกสถานะ</SelectItem>
              {statuses.map((st) => {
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
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="h-9 gap-2 px-3.5">
              <Columns3 className="size-4" />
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
      </div>
    </div>
  );
}

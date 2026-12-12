import { cn } from "@/lib/utils";
import type { QuickTabId } from "@/lib/types";

interface QuickTabsProps {
  activeTab: QuickTabId;
  onTabChange: (tab: QuickTabId) => void;
  counts: Record<QuickTabId, number>;
}

const TAB_ITEMS: Array<{
  id: QuickTabId;
  label: string;
  accent?: "warn" | "info";
}> = [
  { id: "blank", label: "ยังไม่ลงสถานะ", accent: "warn" },
  { id: "today", label: "เข้าใหม่วันนี้" },
  { id: "active", label: "กำลังติดตาม" },
  { id: "missing_latest", label: "ไม่พบในไฟล์ล่าสุด", accent: "info" },
  { id: "closed", label: "ปิดเคสแล้ว" },
  { id: "all", label: "ทั้งหมด" },
];

export function QuickTabs({ activeTab, onTabChange, counts }: QuickTabsProps) {
  return (
    <div className="flex items-center gap-1 overflow-x-auto border-b bg-background px-4 py-1.5">
      {TAB_ITEMS.map((item) => {
        const count = counts[item.id] ?? 0;
        const isActive = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onTabChange(item.id)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer",
              isActive
                ? "bg-secondary text-foreground shadow-xs"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            )}
          >
            <span>{item.label}</span>
            <span
              className={cn(
                "inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.2 text-[11px] font-semibold tabular-nums",
                item.accent === "warn" && count > 0
                  ? "bg-amber-500/20 text-amber-600 dark:text-amber-300"
                  : item.accent === "info" && count > 0
                  ? "bg-sky-500/20 text-sky-600 dark:text-sky-300"
                  : isActive
                  ? "bg-background text-foreground"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}

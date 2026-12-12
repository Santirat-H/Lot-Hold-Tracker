import {
  FolderHeart,
  PanelLeftClose,
  PanelLeftOpen,
  Table2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type AppPage = "lots" | "folders";

interface SidebarProps {
  activePage: AppPage;
  collapsed: boolean;
  folderCount: number;
  onToggleCollapse: () => void;
  onNavigate: (page: AppPage) => void;
}

export function Sidebar({
  activePage,
  collapsed,
  folderCount,
  onToggleCollapse,
  onNavigate,
}: SidebarProps) {
  return (
    <aside
      className={cn(
        "flex h-full shrink-0 flex-col border-r bg-card/40 transition-[width] duration-200",
        collapsed ? "w-16" : "w-56"
      )}
    >
      {/* Top Brand + Collapse */}
      <div
        className={cn(
          "flex h-16 shrink-0 items-center border-b px-3",
          collapsed ? "justify-center" : "justify-between"
        )}
      >
        {!collapsed && (
          <div className="flex items-center gap-2.5 pl-1 min-w-0">
            <span
              className="size-3 rounded-full shrink-0 border border-pink-400/50"
              style={{ backgroundColor: "#FFC9D7" }}
            />
            <span className="truncate text-sm font-semibold tracking-tight">
              Hold Lot Tracker
            </span>
          </div>
        )}

        <Button
          variant="ghost"
          size="icon"
          className="size-8 shrink-0 text-muted-foreground hover:text-foreground"
          onClick={onToggleCollapse}
          title={collapsed ? "ขยาย Sidebar" : "ย่อ Sidebar"}
        >
          {collapsed ? (
            <PanelLeftOpen className="size-4" />
          ) : (
            <PanelLeftClose className="size-4" />
          )}
        </Button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1.5 p-2.5">
        <button
          type="button"
          onClick={() => onNavigate("lots")}
          title="ตาราง Hold Lot"
          className={cn(
            "flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors cursor-pointer",
            collapsed && "justify-center px-0",
            activePage === "lots"
              ? "bg-secondary text-foreground shadow-xs"
              : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
          )}
        >
          <Table2 className="size-4 shrink-0" />
          {!collapsed && <span className="truncate">ตาราง Hold Lot</span>}
        </button>

        <button
          type="button"
          onClick={() => onNavigate("folders")}
          title="Improvement Folders"
          className={cn(
            "flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors cursor-pointer",
            collapsed && "justify-center px-0",
            activePage === "folders"
              ? "bg-secondary text-foreground shadow-xs"
              : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
          )}
        >
          <FolderHeart className="size-4 shrink-0 text-pink-400" />
          {!collapsed && (
            <>
              <span className="flex-1 truncate text-left">Improvement</span>
              {folderCount > 0 && (
                <span className="rounded-full bg-background/80 px-2 py-0.5 text-xs tabular-nums text-muted-foreground">
                  {folderCount}
                </span>
              )}
            </>
          )}
        </button>
      </nav>
    </aside>
  );
}

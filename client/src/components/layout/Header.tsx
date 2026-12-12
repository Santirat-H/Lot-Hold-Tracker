import { useEffect, useRef } from "react";
import {
  FileSpreadsheet,
  Layers,
  Moon,
  Search,
  Settings,
  Sun,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { Theme } from "@/hooks/use-theme";

interface HeaderProps {
  search: string;
  onSearchChange: (val: string) => void;
  latestImportDate: string | null;
  theme: Theme;
  onToggleTheme: () => void;
  onOpenImport: () => void;
  onOpenSettings: () => void;
}

export function Header({
  search,
  onSearchChange,
  latestImportDate,
  theme,
  onToggleTheme,
  onOpenImport,
  onOpenSettings,
}: HeaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !(
          document.activeElement instanceof HTMLInputElement ||
          document.activeElement instanceof HTMLTextAreaElement
        )
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <header className="flex h-13 shrink-0 items-center justify-between gap-3 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      {/* Brand */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="flex size-8 items-center justify-center rounded-md border bg-card shadow-xs">
          <Layers className="size-4 text-foreground" />
        </div>
        <div className="flex items-center gap-2">
          <h1 className="text-sm font-semibold tracking-tight">Hold Lot Tracker</h1>
          {latestImportDate && (
            <Badge
              variant="secondary"
              className="hidden sm:inline-flex font-normal text-[11px] text-muted-foreground"
            >
              อัปเดตล่าสุด {latestImportDate}
            </Badge>
          )}
        </div>
      </div>

      {/* Global Search */}
      <div className="relative flex-1 max-w-xl">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={inputRef}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="ค้นหา Lot, Cust_Assy_Lot, Product, Reason, Comment... (กด /)"
          className="h-8 pl-8 pr-8 text-xs"
        />
        {search && (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
            aria-label="ล้างคำค้นหา"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        <Button size="sm" onClick={onOpenImport} className="h-8 gap-1.5">
          <FileSpreadsheet className="size-3.5" />
          <span>นำเข้า Excel</span>
        </Button>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              className="size-8"
              onClick={onOpenSettings}
              aria-label="ตั้งค่า"
            >
              <Settings className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>ตั้งค่า Filter, สถานะ และประวัตินำเข้า</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              className="size-8"
              onClick={onToggleTheme}
              aria-label="สลับโหมดสี"
            >
              {theme === "dark" ? (
                <Sun className="size-4" />
              ) : (
                <Moon className="size-4" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {theme === "dark" ? "เปลี่ยนเป็น Light Mode" : "เปลี่ยนเป็น Dark Mode"}
          </TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}

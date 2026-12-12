import { FileSpreadsheet, Moon, Settings, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Theme } from "@/hooks/use-theme";

interface HeaderProps {
  theme: Theme;
  onToggleTheme: () => void;
  onOpenImport: () => void;
  onOpenSettings: () => void;
}

export function Header({
  theme,
  onToggleTheme,
  onOpenImport,
  onOpenSettings,
}: HeaderProps) {
  return (
    <header className="shrink-0 border-b bg-background">
      <div className="mx-auto flex h-16 w-full max-w-[1600px] items-center justify-between gap-4 px-6">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-semibold tracking-tight">Hold Lot Tracker</h1>
        </div>

        <div className="flex items-center gap-2.5">
          <Button onClick={onOpenImport} className="h-9 gap-2 px-4">
            <FileSpreadsheet className="size-4" />
            <span>นำเข้า Excel</span>
          </Button>

          <Button
            variant="outline"
            onClick={onOpenSettings}
            className="h-9 gap-2 px-3.5"
          >
            <Settings className="size-4" />
            <span className="hidden sm:inline">ตั้งค่า</span>
          </Button>

          <Button
            variant="outline"
            size="icon"
            className="size-9"
            onClick={onToggleTheme}
            aria-label="สลับโหมดสี"
            title={theme === "dark" ? "เปลี่ยนเป็น Light Mode" : "เปลี่ยนเป็น Dark Mode"}
          >
            {theme === "dark" ? (
              <Sun className="size-4" />
            ) : (
              <Moon className="size-4" />
            )}
          </Button>
        </div>
      </div>
    </header>
  );
}

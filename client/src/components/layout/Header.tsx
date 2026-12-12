import {
  ArrowLeft,
  FileSpreadsheet,
  FolderHeart,
  Moon,
  Plus,
  Settings,
  Sun,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Theme } from "@/hooks/use-theme";
import type { FolderRecord } from "@/lib/types";
import type { AppPage } from "@/components/layout/Sidebar";

interface HeaderProps {
  activePage: AppPage;
  activeFolder: FolderRecord | null;
  theme: Theme;
  onToggleTheme: () => void;
  onBackToFolders: () => void;
  onOpenAddLots: () => void;
  onOpenImport: () => void;
  onOpenSettings: () => void;
}

export function Header({
  activePage,
  activeFolder,
  theme,
  onToggleTheme,
  onBackToFolders,
  onOpenAddLots,
  onOpenImport,
  onOpenSettings,
}: HeaderProps) {
  const isInsideFolder = activePage === "folders" && activeFolder !== null;

  return (
    <header className="shrink-0 border-b bg-background">
      <div className="flex h-16 w-full items-center justify-between gap-4 px-6">
        {/* Left: Current Page Title or Folder Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          {isInsideFolder ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={onBackToFolders}
                className="h-9 gap-1.5 px-3"
              >
                <ArrowLeft className="size-4" />
                <span>กลับ</span>
              </Button>
              <div className="flex items-center gap-2 min-w-0">
                <FolderHeart className="size-5 shrink-0 text-pink-400" />
                <h1 className="truncate text-lg font-semibold tracking-tight">
                  {activeFolder.name}
                </h1>
              </div>
            </>
          ) : (
            <h1 className="text-lg font-semibold tracking-tight">
              {activePage === "folders" ? "Improvement" : "ตาราง Hold Lot"}
            </h1>
          )}
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2.5 shrink-0">
          {isInsideFolder ? (
            <Button onClick={onOpenAddLots} className="h-9 gap-2 px-4">
              <Plus className="size-4" />
              <span>เพิ่ม Lot</span>
            </Button>
          ) : (
            <Button onClick={onOpenImport} className="h-9 gap-2 px-4">
              <FileSpreadsheet className="size-4" />
              <span>นำเข้า Excel</span>
            </Button>
          )}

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

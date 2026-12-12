import { useMemo, useState } from "react";
import {
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PinkFolderIcon } from "@/components/folders/PinkFolderIcon";
import { api } from "@/lib/api";
import type { FolderRecord } from "@/lib/types";

interface FolderGridViewProps {
  folders: FolderRecord[];
  loading: boolean;
  onSelectFolder: (folder: FolderRecord) => void;
  onFoldersChanged: () => void;
}

export function FolderGridView({
  folders,
  loading,
  onSelectFolder,
  onFoldersChanged,
}: FolderGridViewProps) {
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<FolderRecord | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [descInput, setDescInput] = useState("");
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return folders;
    return folders.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q)
    );
  }, [folders, search]);

  const openCreateDialog = () => {
    setEditingFolder(null);
    setNameInput("");
    setDescInput("");
    setDialogOpen(true);
  };

  const openRenameDialog = (folder: FolderRecord) => {
    setEditingFolder(folder);
    setNameInput(folder.name);
    setDescInput(folder.description);
    setDialogOpen(true);
  };

  const handleSaveFolder = async () => {
    const cleanName = nameInput.trim();
    if (!cleanName) {
      toast.warning("กรุณาตั้งชื่อ Folder");
      return;
    }

    setSaving(true);
    try {
      if (editingFolder) {
        await api.updateFolder(editingFolder.id, {
          name: cleanName,
          description: descInput.trim(),
        });
        toast.success(`เปลี่ยนชื่อ Folder เป็น "${cleanName}" แล้ว`);
      } else {
        await api.createFolder({
          name: cleanName,
          description: descInput.trim(),
        });
        toast.success(`สร้าง Folder "${cleanName}" แล้ว`);
      }
      setDialogOpen(false);
      onFoldersChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "บันทึก Folder ไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteFolder = async (folder: FolderRecord) => {
    const ok = window.confirm(
      `ต้องการลบ Folder "${folder.name}" ใช่ไหม?\n(ข้อมูล Lot และ History ในระบบหลักจะยังคงอยู่ครบ ไม่ถูกลบ)`
    );
    if (!ok) return;

    try {
      await api.deleteFolder(folder.id);
      toast.success(`ลบ Folder "${folder.name}" แล้ว`);
      onFoldersChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "ลบ Folder ไม่สำเร็จ");
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-hidden">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Improvement Folders
          </h2>
          <p className="text-sm text-muted-foreground">
            แยกกลุ่ม Lot เพื่อติดตามงาน Improvement (คลิก Folder เพื่อดูตารางและเพิ่ม Lot)
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {folders.length > 0 && (
            <div className="relative w-60">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อ Folder..."
                className="h-9 pl-9 pr-8 text-sm"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          )}

          <Button onClick={openCreateDialog} className="h-9 gap-2 px-4">
            <FolderPlus className="size-4" />
            <span>สร้าง Folder ใหม่</span>
          </Button>
        </div>
      </div>

      {/* Main Folder Grid Area */}
      <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border bg-card/30 p-6">
        {loading && folders.length === 0 ? (
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="flex flex-col items-center gap-3 p-4">
                <div className="h-24 w-28 animate-pulse rounded-xl bg-muted" />
                <div className="h-4 w-24 animate-pulse rounded bg-muted" />
              </div>
            ))}
          </div>
        ) : folders.length === 0 ? (
          <div className="flex h-full min-h-[320px] flex-col items-center justify-center text-center">
            <PinkFolderIcon hasItems className="mb-4 h-24 w-28 opacity-90" />
            <h3 className="text-base font-semibold">ยังไม่มี Folder สำหรับ Improvement</h3>
            <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
              สร้าง Folder เพื่อจัดกลุ่ม Lot ที่ต้องการติดตามแยกตามหัวข้อ Improvement ได้เลย
            </p>
            <Button onClick={openCreateDialog} className="mt-6 h-10 gap-2 px-5">
              <FolderPlus className="size-4" />
              สร้าง Folder แรก
            </Button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
            ไม่พบ Folder ที่ตรงกับ "{search}"
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {filtered.map((folder) => (
              <div
                key={folder.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectFolder(folder)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectFolder(folder);
                  }
                }}
                className="group relative flex flex-col items-center rounded-xl border border-transparent px-4 py-5 text-center transition-all hover:border-border hover:bg-accent/50 focus-visible:border-ring focus-visible:outline-none cursor-pointer"
              >
                {/* Hover context menu (Rename / Delete) */}
                <div
                  className="absolute right-2 top-2 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
                  onClick={(e) => e.stopPropagation()}
                >
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="size-7 rounded-md hover:bg-background/80"
                        aria-label="จัดการ Folder"
                      >
                        <MoreHorizontal className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-40">
                      <DropdownMenuItem
                        onClick={() => openRenameDialog(folder)}
                        className="gap-2 text-sm"
                      >
                        <Pencil className="size-3.5" />
                        <span>เปลี่ยนชื่อ</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => void handleDeleteFolder(folder)}
                        className="gap-2 text-sm text-destructive focus:text-destructive"
                      >
                        <Trash2 className="size-3.5" />
                        <span>ลบ Folder</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                {/* Large Pink Folder Icon */}
                <div className="transition-transform duration-150 group-hover:-translate-y-1">
                  <PinkFolderIcon
                    hasItems={folder.lot_count > 0}
                    className="h-24 w-28 sm:h-28 sm:w-32"
                  />
                </div>

                {/* Folder Name Below */}
                <span
                  className="mt-2.5 line-clamp-2 w-full break-words text-sm font-medium text-foreground"
                  title={folder.name}
                >
                  {folder.name}
                </span>

                <span className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                  {folder.lot_count > 0 ? `${folder.lot_count} Lot` : "ว่าง"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create / Rename Folder Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md p-6">
          <DialogHeader>
            <DialogTitle className="text-lg">
              {editingFolder ? "แก้ไขชื่อ Folder" : "สร้าง Folder ใหม่"}
            </DialogTitle>
            <DialogDescription className="text-sm">
              ตั้งชื่อกลุ่มงาน Improvement เพื่อแยกดูและติดตาม Lot เฉพาะชุดนี้
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="folder-name" className="text-sm">
                ชื่อ Folder
              </Label>
              <Input
                id="folder-name"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleSaveFolder();
                }}
                placeholder="เช่น Bin 4 Yield Improvement, TIU Retest..."
                className="h-10 text-sm"
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="folder-desc" className="text-sm text-muted-foreground">
                รายละเอียดเพิ่มเติม (ไม่บังคับ)
              </Label>
              <Input
                id="folder-desc"
                value={descInput}
                onChange={(e) => setDescInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleSaveFolder();
                }}
                placeholder="โน้ตสั้น ๆ เกี่ยวกับกลุ่มนี้..."
                className="h-10 text-sm"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              className="h-9"
              onClick={() => setDialogOpen(false)}
            >
              ยกเลิก
            </Button>
            <Button
              className="h-9 px-5"
              disabled={saving || !nameInput.trim()}
              onClick={() => void handleSaveFolder()}
            >
              {saving ? "กำลังบันทึก..." : editingFolder ? "บันทึก" : "สร้าง Folder"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

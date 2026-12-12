import { useEffect, useMemo, useState } from "react";
import { Check, MessageSquareText, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import type { FolderCandidateLot, FolderRecord } from "@/lib/types";
import { cn } from "@/lib/utils";

interface AddLotsToFolderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  folder: FolderRecord | null;
  onAdded: () => void;
}

export function AddLotsToFolderDialog({
  open,
  onOpenChange,
  folder,
  onAdded,
}: AddLotsToFolderDialogProps) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [candidates, setCandidates] = useState<FolderCandidateLot[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSearch("");
    setDebouncedSearch("");
    setSelectedIds([]);
  }, [open, folder?.id]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 200);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    if (!open || !folder) return;
    let cancelled = false;
    setLoading(true);
    api
      .getFolderCandidates(folder.id, debouncedSearch)
      .then((res) => {
        if (!cancelled) setCandidates(res.items);
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : "โหลดรายการ Lot ไม่สำเร็จ");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, folder, debouncedSearch]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectableCandidates = useMemo(
    () => candidates.filter((c) => !c.in_folder),
    [candidates]
  );

  const toggleLot = (lotId: number) => {
    setSelectedIds((prev) =>
      prev.includes(lotId) ? prev.filter((id) => id !== lotId) : [...prev, lotId]
    );
  };

  const handleAdd = async () => {
    if (!folder || selectedIds.length === 0) return;
    setSubmitting(true);
    try {
      const res = await api.addLotsToFolder(folder.id, selectedIds);
      toast.success(`เพิ่ม ${res.addedCount} Lot เข้า "${folder.name}" แล้ว`);
      onAdded();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "เพิ่ม Lot ไม่สำเร็จ");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] w-[94vw] max-w-2xl sm:max-w-2xl flex-col gap-4 p-6">
        <DialogHeader>
          <DialogTitle className="text-lg">
            เพิ่ม Lot เข้า "{folder?.name}"
          </DialogTitle>
          <DialogDescription className="text-sm">
            ค้นหาและติ๊กเลือก Lot ที่ต้องการจัดเข้ากลุ่ม Improvement นี้ (เลือกได้หลาย Lot พร้อมกัน)
          </DialogDescription>
        </DialogHeader>

        {/* Search input */}
        <div className="space-y-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาด้วย Comment, Lot, Cust_Assy_Lot, Cust_Code..."
              className="h-10 pl-9 pr-9 text-sm"
              autoFocus
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="size-4" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground px-0.5">
            <span>
              พบ {candidates.length} รายการ
              {selectedIds.length > 0 ? ` · เลือกไว้ ${selectedIds.length} Lot` : ""}
            </span>
            <div className="flex items-center gap-3">
              {selectableCandidates.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const merged = new Set(selectedIds);
                    for (const c of selectableCandidates) merged.add(c.id);
                    setSelectedIds(Array.from(merged));
                  }}
                  className="text-foreground hover:underline cursor-pointer"
                >
                  เลือกทั้งหมดที่แสดง
                </button>
              )}
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-rose-500 hover:underline cursor-pointer"
                >
                  ล้างที่เลือก
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Candidates List */}
        <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border bg-background/60 p-2.5">
          {loading && candidates.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              กำลังโหลดรายการ Lot...
            </p>
          ) : candidates.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              ไม่พบ Lot ในระบบ (ลองนำเข้าไฟล์ Excel ก่อน หรือลองคำค้นหาอื่น)
            </p>
          ) : (
            <div className="space-y-2">
              {candidates.map((item) => {
                const alreadyIn = Boolean(item.in_folder);
                const isSelected = !alreadyIn && selectedSet.has(item.id);
                const checked = alreadyIn || isSelected;
                return (
                  <label
                    key={item.id}
                    className={cn(
                      "flex items-center gap-3.5 rounded-lg border px-3.5 py-3 text-sm transition-all",
                      alreadyIn
                        ? "cursor-default border-border/40 bg-muted/20 opacity-55"
                        : isSelected
                        ? "cursor-pointer border-[#f29eb6] bg-[#FFC9D7]/20 shadow-xs ring-1 ring-[#FFC9D7]/40 dark:border-[#FFC9D7]/65 dark:bg-[#FFC9D7]/15"
                        : "cursor-pointer border-border/60 bg-muted/40 hover:border-border hover:bg-muted/70"
                    )}
                  >
                    <Checkbox
                      checked={checked}
                      disabled={alreadyIn}
                      onCheckedChange={() => !alreadyIn && toggleLot(item.id)}
                      className={cn(
                        isSelected &&
                          "data-[state=checked]:border-[#f29eb6] data-[state=checked]:bg-[#FFC9D7] data-[state=checked]:text-[#3b1522]"
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold tracking-tight text-foreground">
                          {item.Lot}
                        </span>
                        {item.Cust_Assy_Lot && (
                          <span className="font-mono text-xs text-muted-foreground">
                            · {item.Cust_Assy_Lot}
                          </span>
                        )}
                        {item.Cust_Code && (
                          <span className="rounded bg-background/80 border border-border/60 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                            {item.Cust_Code}
                          </span>
                        )}
                      </div>
                      {item.latest_comment ? (
                        <p
                          className="mt-1.5 flex items-start gap-1.5 text-sm font-medium leading-snug text-foreground/95 line-clamp-2"
                          title={item.latest_comment}
                        >
                          <MessageSquareText className="mt-0.5 size-3.5 shrink-0 text-pink-400" />
                          <span className="break-words">{item.latest_comment}</span>
                        </p>
                      ) : (
                        <p className="mt-1 text-xs italic text-muted-foreground/55">
                          ยังไม่มี Comment
                        </p>
                      )}
                    </div>

                    {alreadyIn && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                        <Check className="size-3.5" />
                        อยู่ใน Folder
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            className="h-9"
            onClick={() => onOpenChange(false)}
          >
            ยกเลิก
          </Button>
          <Button
            className="h-9 gap-1.5 px-5"
            disabled={submitting || selectedIds.length === 0}
            onClick={() => void handleAdd()}
          >
            <Plus className="size-4" />
            <span>
              {submitting
                ? "กำลังเพิ่ม..."
                : `เพิ่มเข้า Folder (${selectedIds.length})`}
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

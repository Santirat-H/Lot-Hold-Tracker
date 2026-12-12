import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Plus,
  RotateCcw,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { getStatusColor, STATUS_COLORS } from "@/lib/colors";
import type {
  AppSettingsPayload,
  ImportBatchRecord,
  StatusRecord,
} from "@/lib/types";
import { cn, formatDateTimeShort } from "@/lib/utils";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: AppSettingsPayload;
  statuses: StatusRecord[];
  custCodeFacets: string[];
  attenDispFacets: string[];
  onSettingsUpdated: (next: AppSettingsPayload) => void;
  onStatusesUpdated: () => void;
  onLotsChanged: () => void;
}

export function SettingsDialog({
  open,
  onOpenChange,
  settings,
  statuses,
  custCodeFacets,
  attenDispFacets,
  onSettingsUpdated,
  onStatusesUpdated,
  onLotsChanged,
}: SettingsDialogProps) {
  const [custCodes, setCustCodes] = useState<string[]>([]);
  const [attenDisps, setAttenDisps] = useState<string[]>([]);
  const [newCust, setNewCust] = useState("");
  const [newAtten, setNewAtten] = useState("");
  const [savingFilter, setSavingFilter] = useState(false);

  const [statusDrafts, setStatusDrafts] = useState<Record<number, string>>({});
  const [newStatusName, setNewStatusName] = useState("");
  const [newStatusColor, setNewStatusColor] = useState("blue");
  const [newStatusClosed, setNewStatusClosed] = useState(false);

  const [batches, setBatches] = useState<ImportBatchRecord[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCustCodes(settings.importFilter.custCodes);
    setAttenDisps(settings.importFilter.attenDisps);

    const drafts: Record<number, string> = {};
    for (const s of statuses) drafts[s.id] = s.name;
    setStatusDrafts(drafts);

    void loadBatches();
  }, [open, settings, statuses]);

  const loadBatches = async () => {
    setLoadingBatches(true);
    try {
      const res = await api.getImportBatches();
      setBatches(res.batches);
    } catch {
      // ignore
    } finally {
      setLoadingBatches(false);
    }
  };

  const addTag = (
    value: string,
    list: string[],
    setter: (next: string[]) => void,
    clearInput: () => void
  ) => {
    const clean = value.trim();
    if (!clean) return;
    if (!list.includes(clean)) setter([...list, clean]);
    clearInput();
  };

  const handleSaveFilterSettings = async () => {
    setSavingFilter(true);
    try {
      const updated = await api.saveSettings({
        importFilter: { custCodes, attenDisps },
      });
      onSettingsUpdated(updated);
      toast.success("บันทึกเงื่อนไขการกรองแล้ว");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
    } finally {
      setSavingFilter(false);
    }
  };

  const handleRenameStatus = async (status: StatusRecord) => {
    const nextName = (statusDrafts[status.id] ?? "").trim();
    if (!nextName || nextName === status.name) return;
    try {
      await api.updateStatus(status.id, { name: nextName });
      toast.success(`เปลี่ยนชื่อเป็น "${nextName}" แล้ว`);
      onStatusesUpdated();
      onLotsChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "เปลี่ยนชื่อไม่สำเร็จ");
    }
  };

  const handleUpdateStatusProp = async (
    id: number,
    patch: { color?: string; is_closed?: boolean }
  ) => {
    try {
      await api.updateStatus(id, patch);
      onStatusesUpdated();
      onLotsChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "อัปเดตไม่สำเร็จ");
    }
  };

  const handleMoveStatus = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= statuses.length) return;
    const ids = statuses.map((s) => s.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(target, 0, moved);
    try {
      await api.reorderStatuses(ids);
      onStatusesUpdated();
    } catch {
      toast.error("สลับลำดับไม่สำเร็จ");
    }
  };

  const handleAddStatus = async () => {
    const name = newStatusName.trim();
    if (!name) return;
    try {
      await api.createStatus({
        name,
        color: newStatusColor,
        is_closed: newStatusClosed,
      });
      setNewStatusName("");
      setNewStatusClosed(false);
      toast.success(`เพิ่มสถานะ "${name}" แล้ว`);
      onStatusesUpdated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "เพิ่มสถานะไม่สำเร็จ");
    }
  };

  const handleDeleteStatus = async (st: StatusRecord) => {
    if (!window.confirm(`ต้องการลบสถานะ "${st.name}" ใช่ไหม?`)) return;
    try {
      await api.deleteStatus(st.id);
      toast.success(`ลบสถานะ "${st.name}" แล้ว`);
      onStatusesUpdated();
      onLotsChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "ลบสถานะไม่สำเร็จ");
    }
  };

  const handleUndoBatch = async (batch: ImportBatchRecord) => {
    if (
      !window.confirm(
        `ต้องการยกเลิกการนำเข้า "${batch.filename}"?\nระบบจะลบเฉพาะ Lot ใหม่ที่ยังไม่มี History/PDF`
      )
    ) {
      return;
    }
    try {
      const res = await api.undoImportBatch(batch.id, false);
      toast.success(`ย้อนกลับแล้ว: ลบ Lot ใหม่ ${res.deletedNewLots} รายการ`);
      await loadBatches();
      onLotsChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "ย้อนกลับไม่สำเร็จ");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] w-[94vw] max-w-2xl sm:max-w-2xl flex-col gap-5 p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Settings className="size-5" />
            <span>ตั้งค่า</span>
          </DialogTitle>
          <DialogDescription className="text-sm">
            จัดการชื่อและสีของ Status รวมถึงเงื่อนไขกรองไฟล์ Excel เริ่มต้น
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="statuses" className="flex min-h-0 flex-1 flex-col">
          <TabsList className="grid w-full grid-cols-3 h-10">
            <TabsTrigger value="statuses" className="text-sm">
              สถานะ ({statuses.length})
            </TabsTrigger>
            <TabsTrigger value="filter" className="text-sm">
              กรอง Excel
            </TabsTrigger>
            <TabsTrigger value="batches" className="text-sm">
              ประวัตินำเข้า
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: Status Manager */}
          <TabsContent
            value="statuses"
            className="mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1"
          >
            <div className="space-y-2">
              {statuses.map((st, idx) => {
                const palette = getStatusColor(st.color);
                const draft = statusDrafts[st.id] ?? st.name;
                const isDirty = draft.trim() !== "" && draft.trim() !== st.name;

                return (
                  <div
                    key={st.id}
                    className="flex flex-wrap items-center gap-2.5 rounded-lg border bg-card/50 px-3 py-2.5"
                  >
                    <div className="flex flex-col">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => void handleMoveStatus(idx, -1)}
                        className="rounded p-0.5 text-muted-foreground hover:bg-accent disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowUp className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === statuses.length - 1}
                        onClick={() => void handleMoveStatus(idx, 1)}
                        className="rounded p-0.5 text-muted-foreground hover:bg-accent disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowDown className="size-3.5" />
                      </button>
                    </div>

                    <Popover>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className="flex size-9 items-center justify-center rounded-md border hover:bg-accent cursor-pointer"
                          title="เปลี่ยนสี"
                        >
                          <span className={cn("size-3.5 rounded-full", palette.dot)} />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-48 p-2.5">
                        <div className="grid grid-cols-5 gap-2">
                          {STATUS_COLORS.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() =>
                                void handleUpdateStatusProp(st.id, { color: c.id })
                              }
                              className={cn(
                                "flex size-8 items-center justify-center rounded-md border hover:bg-accent cursor-pointer",
                                st.color === c.id && "ring-2 ring-ring"
                              )}
                            >
                              <span className={cn("size-4 rounded-full", c.dot)} />
                            </button>
                          ))}
                        </div>
                      </PopoverContent>
                    </Popover>

                    <div className="flex flex-1 min-w-[160px] items-center gap-1.5">
                      <Input
                        value={draft}
                        onChange={(e) =>
                          setStatusDrafts((prev) => ({
                            ...prev,
                            [st.id]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void handleRenameStatus(st);
                        }}
                        onBlur={() => void handleRenameStatus(st)}
                        className="h-9 text-sm"
                      />
                      {isDirty && (
                        <Button
                          size="icon"
                          className="size-9"
                          onClick={() => void handleRenameStatus(st)}
                        >
                          <Check className="size-4" />
                        </Button>
                      )}
                    </div>

                    <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                      <Switch
                        checked={Boolean(st.is_closed)}
                        onCheckedChange={(checked) =>
                          void handleUpdateStatusProp(st.id, { is_closed: checked })
                        }
                      />
                      <span>ปิดเคส</span>
                    </label>

                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-9 text-muted-foreground hover:text-destructive"
                      onClick={() => void handleDeleteStatus(st)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                );
              })}
            </div>

            {/* Add new status */}
            <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-dashed p-3">
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="flex size-9 items-center justify-center rounded-md border hover:bg-accent cursor-pointer"
                  >
                    <span
                      className={cn(
                        "size-3.5 rounded-full",
                        getStatusColor(newStatusColor).dot
                      )}
                    />
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-48 p-2.5">
                  <div className="grid grid-cols-5 gap-2">
                    {STATUS_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setNewStatusColor(c.id)}
                        className={cn(
                          "flex size-8 items-center justify-center rounded-md border hover:bg-accent cursor-pointer",
                          newStatusColor === c.id && "ring-2 ring-ring"
                        )}
                      >
                        <span className={cn("size-4 rounded-full", c.dot)} />
                      </button>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>

              <Input
                value={newStatusName}
                onChange={(e) => setNewStatusName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleAddStatus();
                }}
                placeholder="เพิ่มชื่อสถานะใหม่..."
                className="h-9 flex-1 min-w-[160px] text-sm"
              />

              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                <Switch
                  checked={newStatusClosed}
                  onCheckedChange={setNewStatusClosed}
                />
                <span>ปิดเคส</span>
              </label>

              <Button
                className="h-9 gap-1.5"
                disabled={!newStatusName.trim()}
                onClick={() => void handleAddStatus()}
              >
                <Plus className="size-4" />
                เพิ่ม
              </Button>
            </div>
          </TabsContent>

          {/* TAB 2: Default Import Filter */}
          <TabsContent
            value="filter"
            className="mt-4 min-h-0 flex-1 space-y-4 overflow-y-auto pr-1"
          >
            <div className="space-y-3 rounded-lg border p-4">
              <Label className="text-sm font-medium">กรองเริ่มต้น: Cust_Code</Label>
              <div className="flex gap-2">
                <Input
                  value={newCust}
                  onChange={(e) => setNewCust(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTag(newCust, custCodes, setCustCodes, () => setNewCust(""));
                    }
                  }}
                  placeholder="พิมพ์ Cust_Code แล้วกด Enter..."
                  className="h-9 text-sm font-mono"
                />
                <Button
                  variant="secondary"
                  className="h-9"
                  onClick={() =>
                    addTag(newCust, custCodes, setCustCodes, () => setNewCust(""))
                  }
                >
                  เพิ่ม
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {custCodes.map((val) => (
                  <Badge key={val} variant="secondary" className="gap-1.5 px-2.5 py-1 font-mono text-xs">
                    {val}
                    <button
                      type="button"
                      onClick={() =>
                        setCustCodes(custCodes.filter((c) => c !== val))
                      }
                      className="hover:text-destructive cursor-pointer"
                    >
                      <X className="size-3.5" />
                    </button>
                  </Badge>
                ))}
                {custCodeFacets
                  .filter((f) => !custCodes.includes(f))
                  .slice(0, 8)
                  .map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setCustCodes([...custCodes, f])}
                      className="inline-flex items-center gap-1 rounded-md border border-dashed px-2.5 py-1 text-xs font-mono text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                    >
                      + {f}
                    </button>
                  ))}
              </div>
            </div>

            <div className="space-y-3 rounded-lg border p-4">
              <Label className="text-sm font-medium">กรองเริ่มต้น: ATTEN_DISP</Label>
              <div className="flex gap-2">
                <Input
                  value={newAtten}
                  onChange={(e) => setNewAtten(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTag(newAtten, attenDisps, setAttenDisps, () =>
                        setNewAtten("")
                      );
                    }
                  }}
                  placeholder="พิมพ์ ATTEN_DISP แล้วกด Enter..."
                  className="h-9 text-sm"
                />
                <Button
                  variant="secondary"
                  className="h-9"
                  onClick={() =>
                    addTag(newAtten, attenDisps, setAttenDisps, () =>
                      setNewAtten("")
                    )
                  }
                >
                  เพิ่ม
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {attenDisps.map((val) => (
                  <Badge key={val} variant="secondary" className="gap-1.5 px-2.5 py-1 text-xs">
                    {val}
                    <button
                      type="button"
                      onClick={() =>
                        setAttenDisps(attenDisps.filter((c) => c !== val))
                      }
                      className="hover:text-destructive cursor-pointer"
                    >
                      <X className="size-3.5" />
                    </button>
                  </Badge>
                ))}
                {attenDispFacets
                  .filter((f) => !attenDisps.includes(f))
                  .slice(0, 8)
                  .map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setAttenDisps([...attenDisps, f])}
                      className="inline-flex items-center gap-1 rounded-md border border-dashed px-2.5 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                    >
                      + {f}
                    </button>
                  ))}
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                className="h-9 px-5"
                disabled={savingFilter}
                onClick={() => void handleSaveFilterSettings()}
              >
                {savingFilter ? "กำลังบันทึก..." : "บันทึก"}
              </Button>
            </div>
          </TabsContent>

          {/* TAB 3: Import History & Undo */}
          <TabsContent
            value="batches"
            className="mt-4 min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1"
          >
            {loadingBatches ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                กำลังโหลด...
              </p>
            ) : batches.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                ยังไม่มีประวัติการนำเข้า
              </p>
            ) : (
              batches.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card/50 p-3.5"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="truncate text-sm font-medium">{b.filename}</div>
                    <div className="text-xs text-muted-foreground">
                      {formatDateTimeShort(b.created_at)} · ใหม่ +{b.inserted_rows} / อัปเดต{" "}
                      {b.updated_rows}
                    </div>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 gap-1.5 text-destructive hover:text-destructive"
                    onClick={() => void handleUndoBatch(b)}
                  >
                    <RotateCcw className="size-3.5" />
                    Undo
                  </Button>
                </div>
              ))
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

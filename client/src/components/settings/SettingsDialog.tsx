import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  History,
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
  // Filter & threshold state
  const [custCodes, setCustCodes] = useState<string[]>([]);
  const [attenDisps, setAttenDisps] = useState<string[]>([]);
  const [newCust, setNewCust] = useState("");
  const [newAtten, setNewAtten] = useState("");
  const [holdWarn, setHoldWarn] = useState(24);
  const [holdDanger, setHoldDanger] = useState(72);
  const [agingWarn, setAgingWarn] = useState(7);
  const [agingDanger, setAgingDanger] = useState(14);
  const [savingFilter, setSavingFilter] = useState(false);

  // Status editing state
  const [statusDrafts, setStatusDrafts] = useState<Record<number, string>>({});
  const [newStatusName, setNewStatusName] = useState("");
  const [newStatusColor, setNewStatusColor] = useState("blue");
  const [newStatusClosed, setNewStatusClosed] = useState(false);

  // Import batches state
  const [batches, setBatches] = useState<ImportBatchRecord[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCustCodes(settings.importFilter.custCodes);
    setAttenDisps(settings.importFilter.attenDisps);
    setHoldWarn(settings.agingThresholds.holdtimeWarn);
    setHoldDanger(settings.agingThresholds.holdtimeDanger);
    setAgingWarn(settings.agingThresholds.agingDcWarn);
    setAgingDanger(settings.agingThresholds.agingDcDanger);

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

  const handleSaveGeneralSettings = async () => {
    setSavingFilter(true);
    try {
      const updated = await api.saveSettings({
        importFilter: { custCodes, attenDisps },
        agingThresholds: {
          holdtimeWarn: Number(holdWarn) || 24,
          holdtimeDanger: Number(holdDanger) || 72,
          agingDcWarn: Number(agingWarn) || 7,
          agingDcDanger: Number(agingDanger) || 14,
        },
      });
      onSettingsUpdated(updated);
      toast.success("บันทึกการตั้งค่าแล้ว");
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
    const msg = st.usage_count
      ? `สถานะ "${st.name}" กำลังใช้งานอยู่กับ ${st.usage_count} Lot — หากลบ Lot เหล่านั้นจะกลับเป็น "ยังไม่ลงสถานะ" (แต่ชื่อใน History เก่าจะยังอยู่) ยืนยันลบ?`
      : `ต้องการลบสถานะ "${st.name}" ใช่ไหม?`;
    if (!window.confirm(msg)) return;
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
        `ต้องการยกเลิกการนำเข้า "${batch.filename}" (${batch.import_date})?\nระบบจะลบเฉพาะ Lot ที่เพิ่งเพิ่มใหม่ในรอบนี้และยังไม่มี History/PDF`
      )
    ) {
      return;
    }
    try {
      const res = await api.undoImportBatch(batch.id, false);
      toast.success(
        `ย้อนกลับแล้ว: ลบ Lot ใหม่ ${res.deletedNewLots} รายการ${
          res.preservedWithActivity > 0
            ? ` (คงไว้ ${res.preservedWithActivity} รายการที่มี History/PDF แล้ว)`
            : ""
        }`
      );
      await loadBatches();
      onLotsChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "ย้อนกลับไม่สำเร็จ");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] w-[94vw] max-w-3xl sm:max-w-3xl flex-col gap-4 p-5">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Settings className="size-4" />
            <span>ตั้งค่าระบบ</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            ปรับแต่งชื่อและสีของ Status, เงื่อนไขกรอง Excel อัตโนมัติ และดูประวัติการนำเข้า
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="statuses" className="min-h-0 flex-1 flex flex-col">
          <TabsList className="w-full justify-start">
            <TabsTrigger value="statuses">
              จัดการ Status ({statuses.length})
            </TabsTrigger>
            <TabsTrigger value="filter">กรอง Excel & สีเตือน</TabsTrigger>
            <TabsTrigger value="batches" className="gap-1">
              <History className="size-3" />
              ประวัตินำเข้า (Undo)
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: Status Manager */}
          <TabsContent
            value="statuses"
            className="mt-3 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1"
          >
            <p className="text-xs text-muted-foreground">
              แก้ชื่อสถานะให้ตรงกับคำที่ใช้งานจริง เลือกสีป้าย และเปิดสวิตช์{" "}
              <strong className="text-foreground">ปิดเคส</strong>{" "}
              สำหรับสถานะที่ถือว่าจบงานแล้ว (เช่น Released / Scrap)
            </p>

            <div className="space-y-1.5">
              {statuses.map((st, idx) => {
                const palette = getStatusColor(st.color);
                const draft = statusDrafts[st.id] ?? st.name;
                const isDirty = draft.trim() !== "" && draft.trim() !== st.name;

                return (
                  <div
                    key={st.id}
                    className="flex flex-wrap items-center gap-2 rounded-md border bg-card/50 px-2.5 py-2"
                  >
                    {/* Reorder */}
                    <div className="flex flex-col gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => void handleMoveStatus(idx, -1)}
                        className="rounded p-0.5 text-muted-foreground hover:bg-accent disabled:opacity-25 cursor-pointer"
                        title="เลื่อนขึ้น"
                      >
                        <ArrowUp className="size-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === statuses.length - 1}
                        onClick={() => void handleMoveStatus(idx, 1)}
                        className="rounded p-0.5 text-muted-foreground hover:bg-accent disabled:opacity-25 cursor-pointer"
                        title="เลื่อนลง"
                      >
                        <ArrowDown className="size-3" />
                      </button>
                    </div>

                    {/* Color picker */}
                    <Popover>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className="flex size-7 items-center justify-center rounded-md border hover:bg-accent cursor-pointer"
                          title="เปลี่ยนสี"
                        >
                          <span className={cn("size-3 rounded-full", palette.dot)} />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-44 p-2">
                        <div className="grid grid-cols-5 gap-1.5">
                          {STATUS_COLORS.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() =>
                                void handleUpdateStatusProp(st.id, { color: c.id })
                              }
                              className={cn(
                                "flex size-7 items-center justify-center rounded-md border hover:bg-accent cursor-pointer",
                                st.color === c.id && "ring-2 ring-ring"
                              )}
                              title={c.label}
                            >
                              <span className={cn("size-3.5 rounded-full", c.dot)} />
                            </button>
                          ))}
                        </div>
                      </PopoverContent>
                    </Popover>

                    {/* Name input */}
                    <div className="flex flex-1 min-w-[150px] items-center gap-1">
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
                        className="h-7 text-xs"
                      />
                      {isDirty && (
                        <Button
                          size="icon-sm"
                          variant="default"
                          onClick={() => void handleRenameStatus(st)}
                          title="บันทึกชื่อใหม่"
                        >
                          <Check className="size-3.5" />
                        </Button>
                      )}
                    </div>

                    {/* Closed toggle */}
                    <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer">
                      <Switch
                        checked={Boolean(st.is_closed)}
                        onCheckedChange={(checked) =>
                          void handleUpdateStatusProp(st.id, { is_closed: checked })
                        }
                      />
                      <span>ปิดเคส</span>
                    </label>

                    <Badge
                      variant="secondary"
                      className="text-[10px] font-normal tabular-nums"
                    >
                      {st.usage_count ?? 0} Lot
                    </Badge>

                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => void handleDeleteStatus(st)}
                      title="ลบสถานะ"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                );
              })}
            </div>

            {/* Add new status */}
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed p-2.5">
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="flex size-8 items-center justify-center rounded-md border hover:bg-accent cursor-pointer"
                    title="เลือกสีสถานะใหม่"
                  >
                    <span
                      className={cn(
                        "size-3 rounded-full",
                        getStatusColor(newStatusColor).dot
                      )}
                    />
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-44 p-2">
                  <div className="grid grid-cols-5 gap-1.5">
                    {STATUS_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setNewStatusColor(c.id)}
                        className={cn(
                          "flex size-7 items-center justify-center rounded-md border hover:bg-accent cursor-pointer",
                          newStatusColor === c.id && "ring-2 ring-ring"
                        )}
                      >
                        <span className={cn("size-3.5 rounded-full", c.dot)} />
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
                className="h-8 flex-1 min-w-[160px] text-xs"
              />

              <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                <Switch
                  checked={newStatusClosed}
                  onCheckedChange={setNewStatusClosed}
                />
                <span>ปิดเคส</span>
              </label>

              <Button
                size="sm"
                className="h-8 gap-1 text-xs"
                disabled={!newStatusName.trim()}
                onClick={() => void handleAddStatus()}
              >
                <Plus className="size-3.5" />
                เพิ่ม
              </Button>
            </div>
          </TabsContent>

          {/* TAB 2: Default Import Filter & Aging Thresholds */}
          <TabsContent
            value="filter"
            className="mt-3 min-h-0 flex-1 space-y-4 overflow-y-auto pr-1"
          >
            {/* Default Cust_Code */}
            <div className="space-y-2 rounded-lg border p-3">
              <Label className="text-xs font-semibold">
                เงื่อนไขกรองเริ่มต้น: Cust_Code
              </Label>
              <p className="text-[11px] text-muted-foreground">
                หากปล่อยว่างไว้จะไม่จำกัด Cust_Code ตอนอัปโหลด Excel
              </p>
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
                  className="h-8 text-xs font-mono"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-8 text-xs"
                  onClick={() =>
                    addTag(newCust, custCodes, setCustCodes, () => setNewCust(""))
                  }
                >
                  เพิ่ม
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {custCodes.map((val) => (
                  <Badge key={val} variant="secondary" className="gap-1 font-mono text-xs">
                    {val}
                    <button
                      type="button"
                      onClick={() =>
                        setCustCodes(custCodes.filter((c) => c !== val))
                      }
                      className="hover:text-destructive cursor-pointer"
                    >
                      <X className="size-3" />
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
                      className="inline-flex items-center gap-1 rounded-md border border-dashed px-2 py-0.5 text-[11px] font-mono text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                    >
                      + {f}
                    </button>
                  ))}
              </div>
            </div>

            {/* Default ATTEN_DISP */}
            <div className="space-y-2 rounded-lg border p-3">
              <Label className="text-xs font-semibold">
                เงื่อนไขกรองเริ่มต้น: ATTEN_DISP
              </Label>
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
                  placeholder="พิมพ์ค่า ATTEN_DISP แล้วกด Enter..."
                  className="h-8 text-xs"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-8 text-xs"
                  onClick={() =>
                    addTag(newAtten, attenDisps, setAttenDisps, () =>
                      setNewAtten("")
                    )
                  }
                >
                  เพิ่ม
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {attenDisps.map((val) => (
                  <Badge key={val} variant="secondary" className="gap-1 text-xs">
                    {val}
                    <button
                      type="button"
                      onClick={() =>
                        setAttenDisps(attenDisps.filter((c) => c !== val))
                      }
                      className="hover:text-destructive cursor-pointer"
                    >
                      <X className="size-3" />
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
                      className="inline-flex items-center gap-1 rounded-md border border-dashed px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                    >
                      + {f}
                    </button>
                  ))}
              </div>
            </div>

            {/* Aging warning thresholds */}
            <div className="space-y-2.5 rounded-lg border p-3">
              <Label className="text-xs font-semibold">
                เกณฑ์ไฮไลต์สีเตือนในตาราง (Holdtime / Aging_DC)
              </Label>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="space-y-1">
                  <Label className="text-[11px] text-amber-500">Holdtime เตือน (≥ วัน)</Label>
                  <Input
                    type="number"
                    value={holdWarn}
                    onChange={(e) => setHoldWarn(Number(e.target.value))}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-rose-500">Holdtime ด่วน (≥ วัน)</Label>
                  <Input
                    type="number"
                    value={holdDanger}
                    onChange={(e) => setHoldDanger(Number(e.target.value))}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-amber-500">Aging_DC เตือน (≥)</Label>
                  <Input
                    type="number"
                    value={agingWarn}
                    onChange={(e) => setAgingWarn(Number(e.target.value))}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-rose-500">Aging_DC ด่วน (≥)</Label>
                  <Input
                    type="number"
                    value={agingDanger}
                    onChange={(e) => setAgingDanger(Number(e.target.value))}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                size="sm"
                disabled={savingFilter}
                onClick={() => void handleSaveGeneralSettings()}
              >
                {savingFilter ? "กำลังบันทึก..." : "บันทึกการตั้งค่า"}
              </Button>
            </div>
          </TabsContent>

          {/* TAB 3: Import History & Undo */}
          <TabsContent
            value="batches"
            className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1"
          >
            {loadingBatches ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                กำลังโหลด...
              </p>
            ) : batches.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                ยังไม่มีประวัติการนำเข้าไฟล์ Excel
              </p>
            ) : (
              <div className="space-y-2">
                {batches.map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card/50 p-3 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-medium truncate">{b.filename}</div>
                      <div className="text-[11px] text-muted-foreground">
                        วันที่นำเข้า {b.import_date} • บันทึกเมื่อ{" "}
                        {formatDateTimeShort(b.created_at)}
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1 text-[11px]">
                        <Badge variant="secondary" className="font-normal">
                          ไฟล์รวม {b.total_rows}
                        </Badge>
                        <Badge
                          variant="outline"
                          className="border-emerald-500/40 text-emerald-600 dark:text-emerald-400 font-normal"
                        >
                          ใหม่ +{b.inserted_rows}
                        </Badge>
                        <Badge
                          variant="outline"
                          className="border-sky-500/40 text-sky-600 dark:text-sky-400 font-normal"
                        >
                          อัปเดต {b.updated_rows}
                        </Badge>
                      </div>
                    </div>

                    <Button
                      variant="outline"
                      size="xs"
                      className="gap-1 text-destructive hover:text-destructive"
                      onClick={() => void handleUndoBatch(b)}
                    >
                      <RotateCcw className="size-3" />
                      Undo รอบนี้
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

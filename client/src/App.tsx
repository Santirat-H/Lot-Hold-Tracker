import { useCallback, useEffect, useState } from "react";
import { Toaster, toast } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Header } from "@/components/layout/Header";
import { TableToolbar } from "@/components/table/TableToolbar";
import { LotsDataTable } from "@/components/table/LotsDataTable";
import { LotDetailPanel } from "@/components/detail/LotDetailPanel";
import { PdfPreviewDialog } from "@/components/detail/PdfPreviewDialog";
import { ImportExcelDialog } from "@/components/import/ImportExcelDialog";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { useTheme } from "@/hooks/use-theme";
import { api } from "@/lib/api";
import type {
  AppSettingsPayload,
  HoldTimeTier,
  LotRecord,
  LotsListResponse,
  QuickTabId,
  StatusRecord,
} from "@/lib/types";

const DEFAULT_VISIBLE_COLUMNS = [
  "Lot",
  "Cust_Assy_Lot",
  "Status",
  "Comment",
  "Holdtime",
  "Reason",
  "PDF",
];

const DEFAULT_SETTINGS: AppSettingsPayload = {
  importFilter: { custCodes: [], attenDisps: [] },
  agingThresholds: {
    holdtimeWarn: 3,
    holdtimeDanger: 15,
    agingDcWarn: 7,
    agingDcDanger: 14,
  },
  visibleColumns: DEFAULT_VISIBLE_COLUMNS,
};

const EMPTY_COUNTS: Record<QuickTabId, number> = {
  blank: 0,
  today: 0,
  active: 0,
  missing_latest: 0,
  closed: 0,
  all: 0,
};

export default function App() {
  const { theme, toggleTheme } = useTheme();

  const [statuses, setStatuses] = useState<StatusRecord[]>([]);
  const [settings, setSettings] = useState<AppSettingsPayload>(DEFAULT_SETTINGS);

  const [activeTab, setActiveTab] = useState<QuickTabId>("blank");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedStatusIds, setSelectedStatusIds] = useState<string[]>([]);
  const [selectedComments, setSelectedComments] = useState<string[]>([]);
  const [selectedHoldTimeTiers, setSelectedHoldTimeTiers] = useState<
    HoldTimeTier[]
  >([]);
  const [sortBy, setSortBy] = useState("id");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const [listData, setListData] = useState<LotsListResponse>({
    items: [],
    total: 0,
    page: 1,
    pageSize,
    totalPages: 1,
    latestImportDate: null,
    tabCounts: EMPTY_COUNTS,
    facets: {
      custCodes: [],
      attenDisps: [],
      comments: [],
      holdTimeCounts: { red: 0, orange: 0, yellow: 0, green: 0 },
    },
  });
  const [loadingLots, setLoadingLots] = useState(true);
  const [initialTabResolved, setInitialTabResolved] = useState(false);

  const [selectedLotId, setSelectedLotId] = useState<number | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pdfPreview, setPdfPreview] = useState<{
    id: number;
    title: string;
  } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchStatuses = useCallback(async () => {
    try {
      const res = await api.getStatuses();
      setStatuses(res.statuses);
    } catch {
      toast.error("ไม่สามารถโหลดรายการ Status ได้");
    }
  }, []);

  const fetchSettings = useCallback(async () => {
    try {
      const res = await api.getSettings();
      setSettings(res);
    } catch {
      // keep defaults
    }
  }, []);

  useEffect(() => {
    void fetchStatuses();
    void fetchSettings();
  }, [fetchStatuses, fetchSettings]);

  const fetchLots = useCallback(async () => {
    setLoadingLots(true);
    try {
      const res = await api.getLots({
        tab: activeTab,
        search: debouncedSearch,
        statusIds: selectedStatusIds,
        comments: selectedComments,
        holdTimeTiers: selectedHoldTimeTiers,
        sortBy,
        sortDir,
        page,
        pageSize,
      });
      setListData(res);

      if (!initialTabResolved) {
        setInitialTabResolved(true);
        if (activeTab === "blank" && res.tabCounts.blank === 0 && res.tabCounts.all > 0) {
          setActiveTab(res.tabCounts.active > 0 ? "active" : "all");
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "โหลดข้อมูลตารางไม่สำเร็จ");
    } finally {
      setLoadingLots(false);
    }
  }, [
    activeTab,
    debouncedSearch,
    selectedStatusIds,
    selectedComments,
    selectedHoldTimeTiers,
    sortBy,
    sortDir,
    page,
    pageSize,
    initialTabResolved,
  ]);

  useEffect(() => {
    void fetchLots();
  }, [fetchLots]);

  const handleSortChange = (colId: string) => {
    if (sortBy === colId) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(colId);
      setSortDir("asc");
    }
    setPage(1);
  };

  const handleToggleColumn = async (colId: string) => {
    const current = settings.visibleColumns;
    const next = current.includes(colId)
      ? current.filter((c) => c !== colId)
      : [...current, colId];
    setSettings((prev) => ({ ...prev, visibleColumns: next }));
    try {
      await api.saveSettings({ visibleColumns: next });
    } catch {
      // ignore
    }
  };

  const handleResetColumns = async () => {
    setSettings((prev) => ({ ...prev, visibleColumns: DEFAULT_VISIBLE_COLUMNS }));
    try {
      await api.saveSettings({ visibleColumns: DEFAULT_VISIBLE_COLUMNS });
      toast.success("รีเซ็ตคอลัมน์เริ่มต้นแล้ว");
    } catch {
      // ignore
    }
  };

  const handleResetFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setSelectedStatusIds([]);
    setSelectedComments([]);
    setSelectedHoldTimeTiers([]);
    setPage(1);
  };

  const selectedIndex = listData.items.findIndex((i) => i.id === selectedLotId);
  const hasPrev = selectedIndex > 0;
  const hasNext = selectedIndex >= 0 && selectedIndex < listData.items.length - 1;

  return (
    <TooltipProvider>
      <div className="flex h-screen w-screen flex-col overflow-hidden bg-background text-foreground">
        <Header
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenImport={() => setImportOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        <main className="mx-auto flex min-h-0 w-full max-w-[1600px] flex-1 flex-col gap-4 overflow-hidden px-6 py-5">
          <TableToolbar
            activeTab={activeTab}
            onTabChange={(t) => {
              setActiveTab(t);
              if (t === "blank") setSelectedStatusIds([]);
              setPage(1);
            }}
            counts={listData.tabCounts}
            search={searchInput}
            onSearchChange={setSearchInput}
            statuses={statuses}
            selectedStatusIds={selectedStatusIds}
            onSelectedStatusIdsChange={(vals) => {
              setSelectedStatusIds(vals);
              // If user picks statuses while on "blank" tab, switch smoothly to "all" so they see matches!
              if (activeTab === "blank" && vals.length > 0 && !vals.every((v) => v === "none")) {
                setActiveTab("all");
              }
              setPage(1);
            }}
            commentFacets={listData.facets.comments}
            selectedComments={selectedComments}
            onSelectedCommentsChange={(vals) => {
              setSelectedComments(vals);
              // If user filters by Comment while on "blank" tab, switch to "all" so matched lots appear immediately!
              if (activeTab === "blank" && vals.length > 0) {
                setActiveTab("all");
              }
              setPage(1);
            }}
            holdTimeCounts={listData.facets.holdTimeCounts}
            selectedHoldTimeTiers={selectedHoldTimeTiers}
            onSelectedHoldTimeTiersChange={(vals) => {
              setSelectedHoldTimeTiers(vals);
              setPage(1);
            }}
            visibleColumns={settings.visibleColumns}
            onToggleColumn={(c) => void handleToggleColumn(c)}
            onResetColumns={() => void handleResetColumns()}
            onResetFilters={handleResetFilters}
          />

          <div className="flex min-h-0 flex-1 gap-4 overflow-hidden">
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
              <LotsDataTable
                items={listData.items}
                loading={loadingLots}
                total={listData.total}
                allTotal={listData.tabCounts.all}
                page={listData.page}
                pageSize={listData.pageSize}
                totalPages={listData.totalPages}
                selectedLotId={selectedLotId}
                visibleColumns={settings.visibleColumns}
                sortBy={sortBy}
                sortDir={sortDir}
                onSortChange={handleSortChange}
                onPageChange={setPage}
                onSelectLot={(lot: LotRecord) => setSelectedLotId(lot.id)}
                onPreviewPdf={(id, title) => setPdfPreview({ id, title })}
                onOpenImport={() => setImportOpen(true)}
              />
            </div>

            {selectedLotId !== null && (
              <LotDetailPanel
                lotId={selectedLotId}
                statuses={statuses}
                hasPrev={hasPrev}
                hasNext={hasNext}
                onPrev={() =>
                  hasPrev && setSelectedLotId(listData.items[selectedIndex - 1].id)
                }
                onNext={() =>
                  hasNext && setSelectedLotId(listData.items[selectedIndex + 1].id)
                }
                onClose={() => setSelectedLotId(null)}
                onDataChanged={() => void fetchLots()}
                onPreviewPdf={(id, title) => setPdfPreview({ id, title })}
              />
            )}
          </div>
        </main>

        <ImportExcelDialog
          open={importOpen}
          onOpenChange={setImportOpen}
          savedFilter={settings.importFilter}
          onImported={({ insertedRows }) => {
            void fetchSettings();
            void fetchStatuses();
            if (insertedRows > 0) {
              setActiveTab("blank");
              setPage(1);
            }
            void fetchLots();
          }}
        />

        <SettingsDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          settings={settings}
          statuses={statuses}
          custCodeFacets={listData.facets.custCodes}
          attenDispFacets={listData.facets.attenDisps}
          onSettingsUpdated={(next) => setSettings(next)}
          onStatusesUpdated={() => void fetchStatuses()}
          onLotsChanged={() => void fetchLots()}
        />

        <PdfPreviewDialog
          open={Boolean(pdfPreview)}
          attachmentId={pdfPreview?.id ?? null}
          title={pdfPreview?.title ?? ""}
          onClose={() => setPdfPreview(null)}
        />

        <Toaster position="bottom-right" theme={theme} richColors />
      </div>
    </TooltipProvider>
  );
}

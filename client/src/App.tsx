import { useCallback, useEffect, useState } from "react";
import { Toaster, toast } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Header } from "@/components/layout/Header";
import { QuickTabs } from "@/components/table/QuickTabs";
import { FilterBar } from "@/components/table/FilterBar";
import { LotsDataTable } from "@/components/table/LotsDataTable";
import { LotDetailPanel } from "@/components/detail/LotDetailPanel";
import { PdfPreviewDialog } from "@/components/detail/PdfPreviewDialog";
import { ImportExcelDialog } from "@/components/import/ImportExcelDialog";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { useTheme } from "@/hooks/use-theme";
import { api } from "@/lib/api";
import type {
  AppSettingsPayload,
  LotRecord,
  LotsListResponse,
  QuickTabId,
  StatusRecord,
} from "@/lib/types";

const DEFAULT_VISIBLE_COLUMNS = [
  "Lot",
  "Status",
  "Cust_Assy_Lot",
  "Comment",
  "PDF",
  "Cust_Code",
  "Package_Code",
  "Product_No",
  "Operation_Code",
  "Qtyin",
  "Holddate",
  "Holdtime",
  "Aging_DC",
  "Reason",
  "ATTEN_DISP",
];

const DEFAULT_SETTINGS: AppSettingsPayload = {
  importFilter: { custCodes: [], attenDisps: [] },
  agingThresholds: {
    holdtimeWarn: 24,
    holdtimeDanger: 72,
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

  // Reference data
  const [statuses, setStatuses] = useState<StatusRecord[]>([]);
  const [settings, setSettings] = useState<AppSettingsPayload>(DEFAULT_SETTINGS);

  // Query state
  const [activeTab, setActiveTab] = useState<QuickTabId>("blank");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedStatusIds, setSelectedStatusIds] = useState<string[]>([]);
  const [selectedCustCodes, setSelectedCustCodes] = useState<string[]>([]);
  const [selectedAttenDisps, setSelectedAttenDisps] = useState<string[]>([]);
  const [hasPdf, setHasPdf] = useState<"all" | "yes" | "no">("all");
  const [dateField, setDateField] = useState<
    "first_seen_date" | "last_seen_date" | "Holddate"
  >("first_seen_date");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState("id");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  // List state
  const [listData, setListData] = useState<LotsListResponse>({
    items: [],
    total: 0,
    page: 1,
    pageSize: 50,
    totalPages: 1,
    latestImportDate: null,
    tabCounts: EMPTY_COUNTS,
    facets: { custCodes: [], attenDisps: [] },
  });
  const [loadingLots, setLoadingLots] = useState(true);
  const [initialTabResolved, setInitialTabResolved] = useState(false);

  // Selection & modals
  const [selectedLotId, setSelectedLotId] = useState<number | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pdfPreview, setPdfPreview] = useState<{
    id: number;
    title: string;
  } | null>(null);

  // Debounce search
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
        custCodes: selectedCustCodes,
        attenDisps: selectedAttenDisps,
        statusIds: selectedStatusIds,
        hasPdf,
        dateField,
        dateFrom,
        dateTo,
        sortBy,
        sortDir,
        page,
        pageSize,
      });
      setListData(res);

      // On first load, if "blank" tab is empty but there are lots in DB, jump cleanly to "active" or "all"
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
    selectedCustCodes,
    selectedAttenDisps,
    selectedStatusIds,
    hasPdf,
    dateField,
    dateFrom,
    dateTo,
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

  const hasActiveFilters =
    selectedStatusIds.length > 0 ||
    selectedCustCodes.length > 0 ||
    selectedAttenDisps.length > 0 ||
    hasPdf !== "all" ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    Boolean(searchInput.trim());

  const handleResetAllFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setSelectedStatusIds([]);
    setSelectedCustCodes([]);
    setSelectedAttenDisps([]);
    setHasPdf("all");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  // Prev/Next row selection within current page
  const selectedIndex = listData.items.findIndex((i) => i.id === selectedLotId);
  const hasPrev = selectedIndex > 0;
  const hasNext = selectedIndex >= 0 && selectedIndex < listData.items.length - 1;

  const handlePrevLot = () => {
    if (hasPrev) setSelectedLotId(listData.items[selectedIndex - 1].id);
  };
  const handleNextLot = () => {
    if (hasNext) setSelectedLotId(listData.items[selectedIndex + 1].id);
  };

  return (
    <TooltipProvider>
      <div className="flex h-screen w-screen flex-col overflow-hidden bg-background text-foreground">
        <Header
          search={searchInput}
          onSearchChange={setSearchInput}
          latestImportDate={listData.latestImportDate}
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenImport={() => setImportOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        <QuickTabs
          activeTab={activeTab}
          onTabChange={(t) => {
            setActiveTab(t);
            setPage(1);
          }}
          counts={listData.tabCounts}
        />

        <FilterBar
          statuses={statuses}
          custCodeFacets={listData.facets.custCodes}
          attenDispFacets={listData.facets.attenDisps}
          selectedStatusIds={selectedStatusIds}
          onSelectedStatusIdsChange={(v) => {
            setSelectedStatusIds(v);
            setPage(1);
          }}
          selectedCustCodes={selectedCustCodes}
          onSelectedCustCodesChange={(v) => {
            setSelectedCustCodes(v);
            setPage(1);
          }}
          selectedAttenDisps={selectedAttenDisps}
          onSelectedAttenDispsChange={(v) => {
            setSelectedAttenDisps(v);
            setPage(1);
          }}
          hasPdf={hasPdf}
          onHasPdfChange={(v) => {
            setHasPdf(v);
            setPage(1);
          }}
          dateField={dateField}
          onDateFieldChange={(v) => {
            setDateField(v);
            setPage(1);
          }}
          dateFrom={dateFrom}
          dateTo={dateTo}
          onDateRangeChange={(from, to) => {
            setDateFrom(from);
            setDateTo(to);
            setPage(1);
          }}
          visibleColumns={settings.visibleColumns}
          onToggleColumn={(c) => void handleToggleColumn(c)}
          onResetColumns={() => void handleResetColumns()}
          onResetAllFilters={handleResetAllFilters}
          hasActiveFilters={hasActiveFilters}
          totalMatching={listData.total}
        />

        {/* Main Workspace: Left DataTable + Right Split Detail Panel */}
        <main className="flex min-h-0 flex-1 overflow-hidden">
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <LotsDataTable
              items={listData.items}
              loading={loadingLots}
              total={listData.total}
              allTotal={listData.tabCounts.all}
              page={listData.page}
              pageSize={listData.pageSize}
              totalPages={listData.totalPages}
              latestImportDate={listData.latestImportDate}
              selectedLotId={selectedLotId}
              visibleColumns={settings.visibleColumns}
              agingThresholds={settings.agingThresholds}
              sortBy={sortBy}
              sortDir={sortDir}
              onSortChange={handleSortChange}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
              onSelectLot={(lot: LotRecord) => setSelectedLotId(lot.id)}
              onPreviewPdf={(id, title) => setPdfPreview({ id, title })}
              onOpenImport={() => setImportOpen(true)}
            />
          </div>

          {selectedLotId !== null && (
            <LotDetailPanel
              lotId={selectedLotId}
              statuses={statuses}
              latestImportDate={listData.latestImportDate}
              hasPrev={hasPrev}
              hasNext={hasNext}
              onPrev={handlePrevLot}
              onNext={handleNextLot}
              onClose={() => setSelectedLotId(null)}
              onDataChanged={() => void fetchLots()}
              onPreviewPdf={(id, title) => setPdfPreview({ id, title })}
            />
          )}
        </main>

        {/* Modals */}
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

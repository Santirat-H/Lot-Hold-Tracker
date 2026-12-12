export const EXCEL_COLUMNS = [
  "Area",
  "Cust_Code",
  "Grp",
  "Plant",
  "Package_Code",
  "Lot",
  "Cust_Assy_Lot",
  "Wafer_Lot_No",
  "Product_No",
  "Product_Spec",
  "Test_Spec",
  "Product_Revision",
  "Operation_Code",
  "Qtyin",
  "DC",
  "PT_Start_Date",
  "DateTime_In",
  "Lot_In_Time",
  "Holddate",
  "Holdtime",
  "Cum_CYC",
  "Aging_DC",
  "Reason",
  "Reason_Detail",
  "ATTEN_DISP",
  "EIR",
] as const;

export type ExcelColumn = (typeof EXCEL_COLUMNS)[number];

export const COLUMN_GROUPS: Array<{
  id: string;
  title: string;
  columns: ExcelColumn[];
}> = [
  {
    id: "lot_product",
    title: "Lot & Product",
    columns: [
      "Lot",
      "Cust_Assy_Lot",
      "Wafer_Lot_No",
      "Package_Code",
      "Product_No",
      "Product_Spec",
      "Test_Spec",
      "Product_Revision",
      "Qtyin",
      "DC",
    ],
  },
  {
    id: "location",
    title: "Area / Customer / Operation",
    columns: ["Area", "Cust_Code", "Grp", "Plant", "Operation_Code"],
  },
  {
    id: "timing",
    title: "Hold & Timing",
    columns: [
      "Holddate",
      "Holdtime",
      "Aging_DC",
      "Cum_CYC",
      "PT_Start_Date",
      "DateTime_In",
      "Lot_In_Time",
    ],
  },
  {
    id: "reason",
    title: "Reason & Disposition",
    columns: ["Reason", "Reason_Detail", "ATTEN_DISP", "EIR"],
  },
];

export const ALL_TOGGLEABLE_COLUMNS: Array<{ id: string; label: string }> = [
  { id: "Cust_Assy_Lot", label: "Cust_Assy_Lot" },
  { id: "Comment", label: "Comment (ล่าสุด)" },
  { id: "PDF", label: "PDF" },
  { id: "HTML", label: "HTML" },
  { id: "Excel", label: "Excel" },
  { id: "Cust_Code", label: "Cust_Code" },
  { id: "ATTEN_DISP", label: "ATTEN_DISP" },
  { id: "Package_Code", label: "Package_Code" },
  { id: "Product_No", label: "Product_No" },
  { id: "Operation_Code", label: "Operation_Code" },
  { id: "Qtyin", label: "Qtyin" },
  { id: "Holddate", label: "Holddate" },
  { id: "Holdtime", label: "Holdtime" },
  { id: "Aging_DC", label: "Aging_DC" },
  { id: "Cum_CYC", label: "Cum_CYC" },
  { id: "Reason", label: "Reason" },
  { id: "Reason_Detail", label: "Reason_Detail" },
  { id: "EIR", label: "EIR" },
  { id: "Area", label: "Area" },
  { id: "Grp", label: "Grp" },
  { id: "Plant", label: "Plant" },
  { id: "Wafer_Lot_No", label: "Wafer_Lot_No" },
  { id: "Product_Spec", label: "Product_Spec" },
  { id: "Test_Spec", label: "Test_Spec" },
  { id: "Product_Revision", label: "Product_Revision" },
  { id: "DC", label: "DC" },
  { id: "PT_Start_Date", label: "PT_Start_Date" },
  { id: "DateTime_In", label: "DateTime_In" },
  { id: "Lot_In_Time", label: "Lot_In_Time" },
  { id: "first_seen_date", label: "วันที่นำเข้าครั้งแรก" },
  { id: "last_seen_date", label: "พบในไฟล์ล่าสุด" },
];

export type QuickTabId =
  | "blank"
  | "today"
  | "active"
  | "missing_latest"
  | "closed"
  | "all";

export interface StatusRecord {
  id: number;
  name: string;
  color: string;
  is_closed: number;
  sort_order: number;
  is_active: number;
  usage_count?: number;
  created_at: string;
}

export type AttachmentKind = "pdf" | "html" | "excel";

export interface LotAttachmentRecord {
  id: number;
  lot_id: number;
  file_kind: AttachmentKind;
  original_name: string;
  stored_name: string;
  file_size: number;
  mime_type: string;
  uploaded_at: string;
}

export interface ExcelPreviewResponse {
  filename: string;
  sheets: Array<{
    name: string;
    totalRows: number;
    truncated: boolean;
    colCount: number;
    rows: string[][];
  }>;
}

export interface LotHistoryRecord {
  id: number;
  lot_id: number;
  status_id: number | null;
  status_name: string;
  status_color: string;
  comment: string;
  holdtime_snapshot: string;
  aging_dc_snapshot: string;
  created_at: string;
  updated_at: string;
}

export interface LotRecord extends Record<ExcelColumn, string> {
  id: number;
  first_seen_date: string;
  last_seen_date: string;
  excel_updated_at: string;
  first_batch_id: number | null;
  last_batch_id: number | null;
  current_status_id: number | null;
  status_name: string | null;
  status_color: string | null;
  status_is_closed: number;
  latest_comment: string;
  latest_updated_at: string | null;
  created_at: string;
  attachment_count: number;
  history_count: number;
  primary_attachment_id: number | null;
  primary_attachment_name: string | null;
  pdf_attachment_id: number | null;
  pdf_attachment_name: string | null;
  html_attachment_id: number | null;
  html_attachment_name: string | null;
  html_attachment_count: number;
  excel_attachment_id: number | null;
  excel_attachment_name: string | null;
  excel_attachment_count: number;
}

export type HoldTimeTier = "red" | "orange" | "yellow" | "green";

export interface CommentFacet {
  value: string;
  lotCount: number;
}

export interface LotsListResponse {
  items: LotRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  latestImportDate: string | null;
  tabCounts: Record<QuickTabId, number>;
  facets: {
    custCodes: string[];
    attenDisps: string[];
    comments: CommentFacet[];
    holdTimeCounts: Record<HoldTimeTier, number>;
  };
}

export interface LotDetailResponse {
  lot: LotRecord;
  history: LotHistoryRecord[];
  attachments: LotAttachmentRecord[];
}

export interface ImportBatchRecord {
  id: number;
  filename: string;
  import_date: string;
  total_rows: number;
  matched_rows: number;
  inserted_rows: number;
  updated_rows: number;
  filter_json: string;
  created_at: string;
}

export interface SheetSummaryInfo {
  name: string;
  valid: boolean;
  reason?: string;
  headerRowIndex: number;
  rowCount: number;
  inferredDate: string | null;
  detectedColumnsCount: number;
  hasStatusOrComment: boolean;
}

export interface ImportPreviewRow {
  action: "insert" | "update";
  Lot: string;
  Cust_Assy_Lot: string;
  Cust_Code: string;
  ATTEN_DISP: string;
  Package_Code: string;
  Product_No: string;
  Operation_Code: string;
  Qtyin: string;
  Holddate: string;
  Holdtime: string;
  Aging_DC: string;
  Reason: string;
  importedStatus: string;
  importedComment: string;
  occurrencesCount: number;
  latestSheet: string;
  existingStatusName: string | null;
  existingHistoryCount: number;
  existingAttachmentCount: number;
  prevHoldtime: string | null;
}

export interface ImportPreviewResponse {
  filename: string;
  sheetNames: string[];
  sheetsInfo: SheetSummaryInfo[];
  selectedSheets: string[];
  sheetOrder: "ltr" | "rtl";
  reportDate: string | null;
  headerRowIndex: number;
  detectedColumns: string[];
  missingColumns: string[];
  hasStatusOrCommentColumns: boolean;
  skippedSummaryRows: number;
  forwardFilledRows: number;
  totalRows: number;
  distinctCustCodes: Array<{ value: string; count: number }>;
  distinctAttenDisps: Array<{ value: string; count: number }>;
  appliedFilter: {
    custCodes: string[];
    attenDisps: string[];
  };
  summary: {
    matchedRawRows: number;
    matchedUniqueLots: number;
    repeatedAcrossSheets: number;
    newCount: number;
    existingCount: number;
    estimatedHistoryEntries: number;
  };
  previewRows: ImportPreviewRow[];
}

export interface AppSettingsPayload {
  importFilter: {
    custCodes: string[];
    attenDisps: string[];
  };
  agingThresholds: {
    holdtimeWarn: number;
    holdtimeDanger: number;
    agingDcWarn: number;
    agingDcDanger: number;
  };
  visibleColumns: string[];
}

export interface FolderRecord {
  id: number;
  name: string;
  description: string;
  lot_count: number;
  created_at: string;
  updated_at: string;
}

export interface FolderCandidateLot {
  id: number;
  Lot: string;
  Cust_Assy_Lot: string;
  Cust_Code: string;
  Holdtime: string;
  Reason: string;
  latest_comment: string;
  status_name: string | null;
  status_color: string | null;
  in_folder: number;
}

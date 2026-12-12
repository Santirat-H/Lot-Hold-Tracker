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

export interface StatusRecord {
  id: number;
  name: string;
  color: string;
  is_closed: number;
  sort_order: number;
  is_active: number;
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

export interface ImportFilterSettings {
  custCodes: string[];
  attenDisps: string[];
}

export interface AgingThresholds {
  holdtimeWarn: number;
  holdtimeDanger: number;
  agingDcWarn: number;
  agingDcDanger: number;
}

export interface AppSettingsPayload {
  importFilter: ImportFilterSettings;
  agingThresholds: AgingThresholds;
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

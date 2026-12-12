import * as XLSX from "xlsx";
import { EXCEL_COLUMNS, ExcelColumn } from "./types.js";

export interface ParsedExcelRow {
  data: Record<ExcelColumn, string>;
  importedStatus: string;
  importedComment: string;
  sheetName: string;
  sheetDate: string | null;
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

export interface ParsedWorkbookResult {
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
  rows: ParsedExcelRow[];
  distinctCustCodes: Array<{ value: string; count: number }>;
  distinctAttenDisps: Array<{ value: string; count: number }>;
}

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[\s_-]+/g, "");
}

const CANONICAL_MAP = new Map<string, ExcelColumn>();
for (const col of EXCEL_COLUMNS) {
  CANONICAL_MAP.set(normalizeHeader(col), col);
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function isValidYmd(y: number, m: number, d: number): boolean {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  return true;
}

/**
 * Attempts to infer a YYYY-MM-DD date from a sheet name such as:
 * - "2026-12-11", "2026_12_11", "20261211"
 * - "11-Dec", "11 Dec", "11-Dec-26", "11-Dec-2026", "Dec 11", "Dec-11"
 * - "12-11-2026", "11-12-26", "11.12.26"
 */
export function inferDateFromSheetName(sheetName: string): string | null {
  const s = sheetName.trim();
  const currentYear = new Date().getFullYear();

  // YYYY-MM-DD or YYYY/MM/DD or YYYY_MM_DD or YYYY.MM.DD
  let m = s.match(/\b(20\d{2})[-/_.\s](\d{1,2})[-/_.\s](\d{1,2})\b/);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (isValidYmd(y, mo, d)) return `${y}-${pad2(mo)}-${pad2(d)}`;
  }

  // YYYYMMDD
  m = s.match(/\b(20\d{2})(\d{2})(\d{2})\b/);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (isValidYmd(y, mo, d)) return `${y}-${pad2(mo)}-${pad2(d)}`;
  }

  // D-MMM(-YY/YYYY) e.g., "2-Dec", "11 Dec 2026", "09Dec26"
  m = s.match(
    /\b(\d{1,2})[\s._-]*([A-Za-z]{3,9})(?:[\s._-]*(\d{2,4}))?\b/
  );
  if (m) {
    const d = Number(m[1]);
    const mo = MONTH_MAP[m[2].toLowerCase()];
    if (mo) {
      let y = currentYear;
      if (m[3]) {
        const rawY = Number(m[3]);
        y = rawY < 100 ? 2000 + rawY : rawY;
      }
      if (isValidYmd(y, mo, d)) return `${y}-${pad2(mo)}-${pad2(d)}`;
    }
  }

  // MMM-D(-YY/YYYY) e.g., "Dec 11", "Dec-02-2026"
  m = s.match(
    /\b([A-Za-z]{3,9})[\s._-]+(\d{1,2})(?:[\s._-]+(\d{2,4}))?\b/
  );
  if (m) {
    const mo = MONTH_MAP[m[1].toLowerCase()];
    const d = Number(m[2]);
    if (mo) {
      let y = currentYear;
      if (m[3]) {
        const rawY = Number(m[3]);
        y = rawY < 100 ? 2000 + rawY : rawY;
      }
      if (isValidYmd(y, mo, d)) return `${y}-${pad2(mo)}-${pad2(d)}`;
    }
  }

  // DD-MM-YYYY or DD/MM/YY (common in Thailand)
  m = s.match(/\b(\d{1,2})[-/._](\d{1,2})[-/._](\d{2,4})\b/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const rawY = Number(m[3]);
    const y = rawY < 100 ? 2000 + rawY : rawY;
    // Prefer DD-MM-YYYY when a > 12 or standard TH convention
    const [d, mo] = b > 12 ? [b, a] : [a, b];
    if (isValidYmd(y, mo, d)) return `${y}-${pad2(mo)}-${pad2(d)}`;
  }

  return null;
}

/**
 * Extract cut-off / run date from report title rows (e.g. "cut-off as:12/11/2026 07:00" or "Run Date: 12/11/2026 09:15:28")
 * Note: MES MSWIP202 uses M/D/YYYY format (e.g., 12/11/2026 = Dec 11, 2026).
 */
function extractReportDateFromTopRows(matrix: unknown[][], headerRowIdx: number): string | null {
  for (let i = 0; i < headerRowIdx; i++) {
    const row = matrix[i];
    if (!Array.isArray(row)) continue;
    const text = row.map((c) => String(c ?? "")).join(" ");

    // ISO date YYYY-MM-DD
    const iso = text.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
    if (iso) {
      const y = Number(iso[1]);
      const mo = Number(iso[2]);
      const d = Number(iso[3]);
      if (isValidYmd(y, mo, d)) return `${y}-${pad2(mo)}-${pad2(d)}`;
    }

    // US M/D/YYYY from MSWIP reports ("cut-off as:12/11/2026" or "Run Date: 12/11/2026")
    const mdy = text.match(/(?:cut-off\s*as|run\s*date)\s*[:\-]?\s*(\d{1,2})\/(\d{1,2})\/(20\d{2})/i);
    if (mdy) {
      const a = Number(mdy[1]);
      const b = Number(mdy[2]);
      const y = Number(mdy[3]);
      const [mo, d] = a > 12 ? [b, a] : [a, b];
      if (isValidYmd(y, mo, d)) return `${y}-${pad2(mo)}-${pad2(d)}`;
    }
  }
  return null;
}

function formatCellValue(value: unknown, colName: string): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = pad2(value.getMonth() + 1);
    const d = pad2(value.getDate());
    const hh = pad2(value.getHours());
    const mm = pad2(value.getMinutes());
    const ss = pad2(value.getSeconds());

    // For Grp column when user typed short dates like "2-Dec" / "9-Dec"
    if (colName === "Grp" && hh === "00" && mm === "00" && ss === "00") {
      const monthNames = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
      ];
      return `${value.getDate()}-${monthNames[value.getMonth()]}`;
    }

    if (hh === "00" && mm === "00" && ss === "00") {
      return `${y}-${m}-${d}`;
    }
    return `${y}-${m}-${d} ${hh}:${mm}${ss !== "00" ? `:${ss}` : ""}`;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "";
    // Avoid floating point noise like 8.400000000000001
    if (!Number.isInteger(value)) {
      return String(Number(value.toFixed(4)));
    }
    return String(value);
  }
  return String(value).trim();
}

function isSummaryOrSeparatorRow(
  areaVal: string,
  custVal: string,
  lotVal: string
): boolean {
  const areaLow = areaVal.trim().toLowerCase();
  const custLow = custVal.trim().toLowerCase();
  const lotClean = lotVal.trim();

  if (
    areaLow.startsWith("sum ") ||
    areaLow.startsWith("sum:") ||
    areaLow.startsWith("total") ||
    areaLow.startsWith("grand total") ||
    custLow.startsWith("sum ") ||
    custLow.startsWith("sum:") ||
    custLow.startsWith("sum by") ||
    custLow.startsWith("total") ||
    custLow.startsWith("grand total")
  ) {
    return true;
  }

  // Separator lines like "---" or "----" or "—"
  if (!lotClean || /^[-–—=_*.\s]+$/.test(lotClean)) {
    return true;
  }

  const lotLow = lotClean.toLowerCase();
  if (lotLow === "total" || lotLow === "grand total" || lotLow === "subtotal") {
    return true;
  }

  return false;
}

interface SingleSheetParsed {
  info: SheetSummaryInfo;
  reportDate: string | null;
  detectedColumns: ExcelColumn[];
  rows: ParsedExcelRow[];
  skippedSummaryRows: number;
  forwardFilledRows: number;
}

function parseSingleSheet(
  sheet: XLSX.WorkSheet,
  sheetName: string
): SingleSheetParsed {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
    blankrows: false,
  });

  if (matrix.length === 0) {
    return {
      info: {
        name: sheetName,
        valid: false,
        reason: "ไม่มีข้อมูล",
        headerRowIndex: 0,
        rowCount: 0,
        inferredDate: inferDateFromSheetName(sheetName),
        detectedColumnsCount: 0,
        hasStatusOrComment: false,
      },
      reportDate: null,
      detectedColumns: [],
      rows: [],
      skippedSummaryRows: 0,
      forwardFilledRows: 0,
    };
  }

  // Locate header row within first 15 rows
  let bestRowIndex = -1;
  let bestScore = -1;
  const maxScan = Math.min(matrix.length, 15);

  for (let i = 0; i < maxScan; i++) {
    const row = matrix[i];
    if (!Array.isArray(row)) continue;
    let score = 0;
    let hasLot = false;
    for (const cell of row) {
      const norm = normalizeHeader(String(cell ?? ""));
      if (!norm) continue;
      if (CANONICAL_MAP.has(norm)) {
        score += 1;
        if (CANONICAL_MAP.get(norm) === "Lot") hasLot = true;
      }
    }
    if (hasLot && score >= 3) {
      score += 20;
      if (score > bestScore) {
        bestScore = score;
        bestRowIndex = i;
      }
    }
  }

  if (bestRowIndex === -1) {
    return {
      info: {
        name: sheetName,
        valid: false,
        reason: 'ไม่พบหัวตารางที่มีคอลัมน์ "Lot"',
        headerRowIndex: 0,
        rowCount: 0,
        inferredDate: inferDateFromSheetName(sheetName),
        detectedColumnsCount: 0,
        hasStatusOrComment: false,
      },
      reportDate: null,
      detectedColumns: [],
      rows: [],
      skippedSummaryRows: 0,
      forwardFilledRows: 0,
    };
  }

  const headerRow = matrix[bestRowIndex] ?? [];
  const colIndexMap = new Map<ExcelColumn, number>();
  let statusColIdx = -1;
  let commentColIdx = -1;

  for (let c = 0; c < headerRow.length; c++) {
    const rawHeader = String(headerRow[c] ?? "").trim();
    const norm = normalizeHeader(rawHeader);
    if (!norm) continue;
    const canonical = CANONICAL_MAP.get(norm);
    if (canonical && !colIndexMap.has(canonical)) {
      colIndexMap.set(canonical, c);
    } else if (norm === "status" && statusColIdx === -1) {
      statusColIdx = c;
    } else if (norm === "comment" && commentColIdx === -1) {
      commentColIdx = c;
    }
  }

  const detectedColumns = EXCEL_COLUMNS.filter((c) => colIndexMap.has(c));
  const reportDate = extractReportDateFromTopRows(matrix, bestRowIndex);
  const sheetDate = reportDate ?? inferDateFromSheetName(sheetName);

  const rows: ParsedExcelRow[] = [];
  let skippedSummaryRows = 0;
  let forwardFilledRows = 0;

  // Forward-fill state for MES grouped reports (MSWIP202)
  let carriedArea = "";
  let carriedCustCode = "";
  let carriedGrp = "";

  for (let r = bestRowIndex + 1; r < matrix.length; r++) {
    const rawRow = matrix[r];
    if (!Array.isArray(rawRow)) continue;

    const areaIdx = colIndexMap.get("Area");
    const custIdx = colIndexMap.get("Cust_Code");
    const grpIdx = colIndexMap.get("Grp");
    const lotIdx = colIndexMap.get("Lot")!;

    const rawArea = areaIdx !== undefined ? formatCellValue(rawRow[areaIdx], "Area") : "";
    const rawCust = custIdx !== undefined ? formatCellValue(rawRow[custIdx], "Cust_Code") : "";
    const rawGrp = grpIdx !== undefined ? formatCellValue(rawRow[grpIdx], "Grp") : "";
    const rawLot = formatCellValue(rawRow[lotIdx], "Lot");

    // Skip summary / subtotal / separator rows (e.g. "Sum by cust:ADI", "Sum for Area...", "Sum for all", "----")
    if (isSummaryOrSeparatorRow(rawArea, rawCust, rawLot)) {
      const combined = `${rawArea} ${rawCust}`.toLowerCase();
      if (
        combined.includes("sum ") ||
        combined.includes("sum:") ||
        combined.includes("total")
      ) {
        // Reset group carry on subtotal boundaries
        carriedArea = "";
        carriedCustCode = "";
        carriedGrp = "";
        skippedSummaryRows += 1;
      } else if (rawLot && /^[-–—=_*.\s]+$/.test(rawLot)) {
        skippedSummaryRows += 1;
      }
      continue;
    }

    const data = {} as Record<ExcelColumn, string>;
    for (const col of EXCEL_COLUMNS) {
      const idx = colIndexMap.get(col);
      data[col] = idx !== undefined ? formatCellValue(rawRow[idx], col) : "";
    }

    // Smart Forward-Fill:
    // In MSWIP202 grouped reports, Area / Cust_Code / Grp appear on the first row of each group and are blank below.
    // In personal sheets (mock_olddata), Cust_Code is present on every row while Grp holds per-row notes, so Grp must NOT be forward-filled there!
    if (data.Cust_Code) {
      carriedCustCode = data.Cust_Code;
      if (data.Area) carriedArea = data.Area;
      carriedGrp = data.Grp;
    } else if (carriedCustCode) {
      data.Cust_Code = carriedCustCode;
      if (!data.Area && carriedArea) data.Area = carriedArea;
      if (!data.Grp && carriedGrp) data.Grp = carriedGrp;
      forwardFilledRows += 1;
    }

    const importedStatus =
      statusColIdx !== -1 ? formatCellValue(rawRow[statusColIdx], "Status") : "";
    const importedComment =
      commentColIdx !== -1 ? formatCellValue(rawRow[commentColIdx], "Comment") : "";

    rows.push({
      data,
      importedStatus,
      importedComment,
      sheetName,
      sheetDate,
    });
  }

  return {
    info: {
      name: sheetName,
      valid: true,
      headerRowIndex: bestRowIndex + 1,
      rowCount: rows.length,
      inferredDate: sheetDate,
      detectedColumnsCount: detectedColumns.length,
      hasStatusOrComment: statusColIdx !== -1 || commentColIdx !== -1,
    },
    reportDate,
    detectedColumns,
    rows,
    skippedSummaryRows,
    forwardFilledRows,
  };
}

export function parseExcelBuffer(
  buffer: Buffer,
  options?: {
    sheetNames?: string[];
    sheetOrder?: "ltr" | "rtl";
  }
): ParsedWorkbookResult {
  const workbook = XLSX.read(buffer, {
    type: "buffer",
    cellDates: true,
    raw: true,
  });

  const allSheetNames = workbook.SheetNames;
  if (allSheetNames.length === 0) {
    throw new Error("ไม่พบ Sheet ในไฟล์ Excel นี้");
  }

  const parsedMap = new Map<string, SingleSheetParsed>();
  const sheetsInfo: SheetSummaryInfo[] = [];

  for (const name of allSheetNames) {
    const parsed = parseSingleSheet(workbook.Sheets[name], name);
    parsedMap.set(name, parsed);
    sheetsInfo.push(parsed.info);
  }

  const validSheets = sheetsInfo.filter((s) => s.valid);
  if (validSheets.length === 0) {
    throw new Error(
      'ไม่พบ Sheet ที่มีคอลัมน์ "Lot" ในไฟล์ Excel นี้ กรุณาตรวจสอบหัวตาราง'
    );
  }

  const sheetOrder: "ltr" | "rtl" = options?.sheetOrder === "rtl" ? "rtl" : "ltr";

  let selectedSheets: string[];
  if (options?.sheetNames && options.sheetNames.length > 0) {
    const requestedSet = new Set(options.sheetNames);
    selectedSheets = validSheets
      .map((s) => s.name)
      .filter((name) => requestedSet.has(name));
    if (selectedSheets.length === 0) {
      selectedSheets = validSheets.map((s) => s.name);
    }
  } else {
    // Default: include all valid sheets so multi-sheet old files work effortlessly out of the box!
    selectedSheets = validSheets.map((s) => s.name);
  }

  const orderedSheets =
    sheetOrder === "rtl" ? [...selectedSheets].reverse() : [...selectedSheets];

  const rows: ParsedExcelRow[] = [];
  const detectedSet = new Set<ExcelColumn>();
  let hasStatusOrCommentColumns = false;
  let skippedSummaryRows = 0;
  let forwardFilledRows = 0;
  let reportDate: string | null = null;
  let headerRowIndex = 1;

  const custCounts = new Map<string, number>();
  const attenCounts = new Map<string, number>();

  for (const name of orderedSheets) {
    const sp = parsedMap.get(name);
    if (!sp || !sp.info.valid) continue;
    headerRowIndex = sp.info.headerRowIndex;
    if (sp.reportDate) reportDate = sp.reportDate;
    if (sp.info.hasStatusOrComment) hasStatusOrCommentColumns = true;
    skippedSummaryRows += sp.skippedSummaryRows;
    forwardFilledRows += sp.forwardFilledRows;
    for (const c of sp.detectedColumns) detectedSet.add(c);

    for (const row of sp.rows) {
      rows.push(row);
      const cust = row.data.Cust_Code || "(ว่าง)";
      const atten = row.data.ATTEN_DISP || "(ว่าง)";
      custCounts.set(cust, (custCounts.get(cust) ?? 0) + 1);
      attenCounts.set(atten, (attenCounts.get(atten) ?? 0) + 1);
    }
  }

  const detectedColumns = EXCEL_COLUMNS.filter((c) => detectedSet.has(c));
  const missingColumns = EXCEL_COLUMNS.filter((c) => !detectedSet.has(c));

  const toSortedList = (m: Map<string, number>) =>
    Array.from(m.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));

  return {
    sheetNames: allSheetNames,
    sheetsInfo,
    selectedSheets: orderedSheets,
    sheetOrder,
    reportDate,
    headerRowIndex,
    detectedColumns,
    missingColumns,
    hasStatusOrCommentColumns,
    skippedSummaryRows,
    forwardFilledRows,
    totalRows: rows.length,
    rows,
    distinctCustCodes: toSortedList(custCounts),
    distinctAttenDisps: toSortedList(attenCounts),
  };
}

export interface MergedLotGroup {
  lot: string;
  latestRow: ParsedExcelRow;
  firstSeenDate: string | null;
  lastSeenDate: string | null;
  occurrences: ParsedExcelRow[];
}

export function filterAndGroupByLot(
  rows: ParsedExcelRow[],
  custCodes: string[],
  attenDisps: string[]
): {
  groups: MergedLotGroup[];
  matchedRawRows: number;
  repeatedAcrossSheets: number;
} {
  const custSet = new Set(
    custCodes.map((v) => v.trim().toLowerCase()).filter(Boolean)
  );
  const attenSet = new Set(
    attenDisps.map((v) => v.trim().toLowerCase()).filter(Boolean)
  );

  const byLot = new Map<string, MergedLotGroup>();
  let matchedRawRows = 0;
  let repeatedAcrossSheets = 0;

  for (const row of rows) {
    if (custSet.size > 0) {
      const val = (row.data.Cust_Code || "(ว่าง)").trim().toLowerCase();
      if (!custSet.has(val)) continue;
    }
    if (attenSet.size > 0) {
      const val = (row.data.ATTEN_DISP || "(ว่าง)").trim().toLowerCase();
      if (!attenSet.has(val)) continue;
    }

    matchedRawRows += 1;
    const key = row.data.Lot.trim();
    const existing = byLot.get(key);
    if (existing) {
      repeatedAcrossSheets += 1;
      existing.occurrences.push(row);
      existing.latestRow = row;
      if (row.sheetDate) {
        if (!existing.firstSeenDate) existing.firstSeenDate = row.sheetDate;
        existing.lastSeenDate = row.sheetDate;
      }
    } else {
      byLot.set(key, {
        lot: key,
        latestRow: row,
        firstSeenDate: row.sheetDate,
        lastSeenDate: row.sheetDate,
        occurrences: [row],
      });
    }
  }

  return {
    groups: Array.from(byLot.values()),
    matchedRawRows,
    repeatedAcrossSheets,
  };
}

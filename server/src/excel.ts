import * as XLSX from "xlsx";
import { EXCEL_COLUMNS, ExcelColumn } from "./types.js";

export interface ParsedExcelRow {
  data: Record<ExcelColumn, string>;
  importedStatus: string;
  importedComment: string;
}

export interface ParsedWorkbookResult {
  sheetNames: string[];
  selectedSheet: string;
  headerRowIndex: number;
  detectedColumns: string[];
  missingColumns: string[];
  hasStatusOrCommentColumns: boolean;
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

function formatCellValue(value: unknown, colName: string): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const pad = (n: number) => String(n).padStart(2, "0");
    const y = value.getFullYear();
    const m = pad(value.getMonth() + 1);
    const d = pad(value.getDate());
    const hh = pad(value.getHours());
    const mm = pad(value.getMinutes());
    const ss = pad(value.getSeconds());
    const isDateOnlyField = colName === "Holddate" || colName === "PT_Start_Date";
    if (isDateOnlyField && hh === "00" && mm === "00" && ss === "00") {
      return `${y}-${m}-${d}`;
    }
    if (hh === "00" && mm === "00" && ss === "00") {
      return `${y}-${m}-${d}`;
    }
    return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  return String(value).trim();
}

export function parseExcelBuffer(
  buffer: Buffer,
  requestedSheet?: string
): ParsedWorkbookResult {
  const workbook = XLSX.read(buffer, {
    type: "buffer",
    cellDates: true,
    raw: true,
  });

  const sheetNames = workbook.SheetNames;
  if (sheetNames.length === 0) {
    throw new Error("ไม่พบ Sheet ในไฟล์ Excel นี้");
  }

  const selectedSheet =
    requestedSheet && sheetNames.includes(requestedSheet)
      ? requestedSheet
      : sheetNames[0];
  const sheet = workbook.Sheets[selectedSheet];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
    blankrows: false,
  });

  if (matrix.length === 0) {
    throw new Error("Sheet นี้ไม่มีข้อมูล");
  }

  // Locate header row within the first 15 rows by finding the row with most canonical column matches (requiring 'Lot')
  let bestRowIndex = 0;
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
    if (hasLot) score += 10;
    if (score > bestScore) {
      bestScore = score;
      bestRowIndex = i;
    }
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

  if (!colIndexMap.has("Lot")) {
    throw new Error(
      'ไม่พบคอลัมน์ "Lot" ในไฟล์ Excel กรุณาตรวจสอบหัวตารางหรือเลือก Sheet ที่ถูกต้อง'
    );
  }

  const detectedColumns = EXCEL_COLUMNS.filter((c) => colIndexMap.has(c));
  const missingColumns = EXCEL_COLUMNS.filter((c) => !colIndexMap.has(c));

  const custCounts = new Map<string, number>();
  const attenCounts = new Map<string, number>();
  const rows: ParsedExcelRow[] = [];

  for (let r = bestRowIndex + 1; r < matrix.length; r++) {
    const rawRow = matrix[r];
    if (!Array.isArray(rawRow)) continue;

    const lotIdx = colIndexMap.get("Lot")!;
    const lotValue = formatCellValue(rawRow[lotIdx], "Lot");
    if (!lotValue) continue;

    const data = {} as Record<ExcelColumn, string>;
    for (const col of EXCEL_COLUMNS) {
      const idx = colIndexMap.get(col);
      data[col] = idx !== undefined ? formatCellValue(rawRow[idx], col) : "";
    }

    const importedStatus =
      statusColIdx !== -1 ? formatCellValue(rawRow[statusColIdx], "Status") : "";
    const importedComment =
      commentColIdx !== -1 ? formatCellValue(rawRow[commentColIdx], "Comment") : "";

    const cust = data.Cust_Code || "(ว่าง)";
    const atten = data.ATTEN_DISP || "(ว่าง)";
    custCounts.set(cust, (custCounts.get(cust) ?? 0) + 1);
    attenCounts.set(atten, (attenCounts.get(atten) ?? 0) + 1);

    rows.push({ data, importedStatus, importedComment });
  }

  const toSortedList = (m: Map<string, number>) =>
    Array.from(m.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));

  return {
    sheetNames,
    selectedSheet,
    headerRowIndex: bestRowIndex + 1,
    detectedColumns,
    missingColumns,
    hasStatusOrCommentColumns: statusColIdx !== -1 || commentColIdx !== -1,
    totalRows: rows.length,
    rows,
    distinctCustCodes: toSortedList(custCounts),
    distinctAttenDisps: toSortedList(attenCounts),
  };
}

export function filterAndDedupeRows(
  rows: ParsedExcelRow[],
  custCodes: string[],
  attenDisps: string[]
): { matched: ParsedExcelRow[]; duplicatesInFile: number } {
  const custSet = new Set(
    custCodes.map((v) => v.trim().toLowerCase()).filter(Boolean)
  );
  const attenSet = new Set(
    attenDisps.map((v) => v.trim().toLowerCase()).filter(Boolean)
  );

  const byLot = new Map<string, ParsedExcelRow>();
  let duplicatesInFile = 0;

  for (const row of rows) {
    if (custSet.size > 0) {
      const val = (row.data.Cust_Code || "(ว่าง)").trim().toLowerCase();
      if (!custSet.has(val)) continue;
    }
    if (attenSet.size > 0) {
      const val = (row.data.ATTEN_DISP || "(ว่าง)").trim().toLowerCase();
      if (!attenSet.has(val)) continue;
    }
    const key = row.data.Lot.trim();
    if (byLot.has(key)) {
      duplicatesInFile += 1;
    }
    byLot.set(key, row);
  }

  return {
    matched: Array.from(byLot.values()),
    duplicatesInFile,
  };
}

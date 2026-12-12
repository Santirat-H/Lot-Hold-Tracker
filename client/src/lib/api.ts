import type {
  AppSettingsPayload,
  ImportBatchRecord,
  ImportPreviewResponse,
  LotAttachmentRecord,
  LotDetailResponse,
  LotsListResponse,
  QuickTabId,
  StatusRecord,
} from "./types";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const text = await res.text();
  let data: unknown = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }
  if (!res.ok) {
    const errMsg =
      typeof data === "object" && data !== null && "error" in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export interface LotsQueryParams {
  tab: QuickTabId;
  search?: string;
  custCodes?: string[];
  attenDisps?: string[];
  statusIds?: string[];
  hasPdf?: "all" | "yes" | "no";
  dateField?: "first_seen_date" | "last_seen_date" | "Holddate";
  dateFrom?: string;
  dateTo?: string;
  sortBy?: string;
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export const api = {
  getLots(params: LotsQueryParams): Promise<LotsListResponse> {
    const sp = new URLSearchParams();
    sp.set("tab", params.tab);
    if (params.search) sp.set("search", params.search);
    if (params.custCodes?.length) sp.set("custCodes", params.custCodes.join(","));
    if (params.attenDisps?.length) sp.set("attenDisps", params.attenDisps.join(","));
    if (params.statusIds?.length) sp.set("statusIds", params.statusIds.join(","));
    if (params.hasPdf && params.hasPdf !== "all") sp.set("hasPdf", params.hasPdf);
    if (params.dateField) sp.set("dateField", params.dateField);
    if (params.dateFrom) sp.set("dateFrom", params.dateFrom);
    if (params.dateTo) sp.set("dateTo", params.dateTo);
    if (params.sortBy) sp.set("sortBy", params.sortBy);
    if (params.sortDir) sp.set("sortDir", params.sortDir);
    if (params.page) sp.set("page", String(params.page));
    if (params.pageSize) sp.set("pageSize", String(params.pageSize));
    return request<LotsListResponse>(`/api/lots?${sp.toString()}`);
  },

  getLotDetail(lotId: number): Promise<LotDetailResponse> {
    return request<LotDetailResponse>(`/api/lots/${lotId}`);
  },

  deleteLot(lotId: number): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/lots/${lotId}`, { method: "DELETE" });
  },

  addLotHistory(
    lotId: number,
    payload: { status_id: number | null; comment: string }
  ): Promise<LotDetailResponse> {
    return request<LotDetailResponse>(`/api/lots/${lotId}/history`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },

  updateLotHistory(
    lotId: number,
    historyId: number,
    payload: { status_id?: number | null; comment?: string }
  ): Promise<LotDetailResponse> {
    return request<LotDetailResponse>(`/api/lots/${lotId}/history/${historyId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },

  deleteLotHistory(lotId: number, historyId: number): Promise<LotDetailResponse> {
    return request<LotDetailResponse>(`/api/lots/${lotId}/history/${historyId}`, {
      method: "DELETE",
    });
  },

  uploadPdf(
    lotId: number,
    file: File,
    replace = true
  ): Promise<{ attachment: LotAttachmentRecord; attachments: LotAttachmentRecord[] }> {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("replace", replace ? "true" : "false");
    return request(`/api/lots/${lotId}/pdf`, {
      method: "POST",
      body: fd,
    });
  },

  deleteAttachment(
    attachmentId: number
  ): Promise<{ ok: boolean; attachments: LotAttachmentRecord[] }> {
    return request(`/api/attachments/${attachmentId}`, { method: "DELETE" });
  },

  getPdfUrl(attachmentId: number, download = false): string {
    return `/api/attachments/${attachmentId}/file${download ? "?download=1" : ""}`;
  },

  previewExcel(options: {
    file: File;
    sheetNames?: string[];
    sheetOrder?: "ltr" | "rtl";
    custCodes?: string[];
    attenDisps?: string[];
    useSavedFilter?: boolean;
  }): Promise<ImportPreviewResponse> {
    const fd = new FormData();
    fd.append("file", options.file);
    if (options.sheetNames && options.sheetNames.length > 0) {
      fd.append("sheetNames", JSON.stringify(options.sheetNames));
    }
    if (options.sheetOrder) fd.append("sheetOrder", options.sheetOrder);
    if (options.useSavedFilter) {
      fd.append("useSavedFilter", "true");
    } else {
      fd.append("custCodes", JSON.stringify(options.custCodes ?? []));
      fd.append("attenDisps", JSON.stringify(options.attenDisps ?? []));
    }
    return request<ImportPreviewResponse>("/api/import/preview", {
      method: "POST",
      body: fd,
    });
  },

  commitExcel(options: {
    file: File;
    sheetNames?: string[];
    sheetOrder: "ltr" | "rtl";
    custCodes: string[];
    attenDisps: string[];
    importDate: string;
    saveFilterAsDefault: boolean;
    importExistingStatusComment: boolean;
  }): Promise<{
    batch: ImportBatchRecord;
    insertedRows: number;
    updatedRows: number;
    matchedRows: number;
    importedHistoryCount: number;
  }> {
    const fd = new FormData();
    fd.append("file", options.file);
    if (options.sheetNames && options.sheetNames.length > 0) {
      fd.append("sheetNames", JSON.stringify(options.sheetNames));
    }
    fd.append("sheetOrder", options.sheetOrder);
    fd.append("custCodes", JSON.stringify(options.custCodes));
    fd.append("attenDisps", JSON.stringify(options.attenDisps));
    fd.append("importDate", options.importDate);
    fd.append("saveFilterAsDefault", String(options.saveFilterAsDefault));
    fd.append(
      "importExistingStatusComment",
      String(options.importExistingStatusComment)
    );
    return request("/api/import/commit", {
      method: "POST",
      body: fd,
    });
  },

  getImportBatches(): Promise<{ batches: ImportBatchRecord[] }> {
    return request<{ batches: ImportBatchRecord[] }>("/api/import/batches");
  },

  undoImportBatch(
    batchId: number,
    force = false
  ): Promise<{ ok: boolean; deletedNewLots: number; preservedWithActivity: number }> {
    return request(`/api/import/batches/${batchId}?force=${force ? "true" : "false"}`, {
      method: "DELETE",
    });
  },

  getStatuses(): Promise<{ statuses: StatusRecord[] }> {
    return request<{ statuses: StatusRecord[] }>("/api/statuses");
  },

  createStatus(payload: {
    name: string;
    color: string;
    is_closed: boolean;
  }): Promise<{ status: StatusRecord }> {
    return request("/api/statuses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },

  updateStatus(
    id: number,
    payload: {
      name?: string;
      color?: string;
      is_closed?: boolean;
      is_active?: boolean;
      sort_order?: number;
    }
  ): Promise<{ status: StatusRecord }> {
    return request(`/api/statuses/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },

  reorderStatuses(ids: number[]): Promise<{ statuses: StatusRecord[] }> {
    return request("/api/statuses/reorder", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    });
  },

  deleteStatus(id: number): Promise<{ ok: boolean }> {
    return request(`/api/statuses/${id}`, { method: "DELETE" });
  },

  getSettings(): Promise<AppSettingsPayload> {
    return request<AppSettingsPayload>("/api/settings");
  },

  saveSettings(payload: Partial<AppSettingsPayload>): Promise<AppSettingsPayload> {
    return request<AppSettingsPayload>("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },
};

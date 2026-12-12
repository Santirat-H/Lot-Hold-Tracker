import type {
  AppSettingsPayload,
  AttachmentKind,
  ExcelPreviewResponse,
  FolderCandidateLot,
  FolderRecord,
  HoldTimeTier,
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
  folderId?: number | null;
  search?: string;
  custCodes?: string[];
  attenDisps?: string[];
  statusIds?: string[];
  comments?: string[];
  holdTimeTiers?: HoldTimeTier[];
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
    return request<LotsListResponse>("/api/lots/query", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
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

  getLotAttachments(
    lotId: number,
    kind?: AttachmentKind
  ): Promise<{ attachments: LotAttachmentRecord[] }> {
    const q = kind ? `?kind=${encodeURIComponent(kind)}` : "";
    return request(`/api/lots/${lotId}/attachments${q}`);
  },

  uploadAttachments(
    lotId: number,
    kind: AttachmentKind,
    files: File[]
  ): Promise<{
    uploadedCount: number;
    attachment: LotAttachmentRecord | null;
    attachments: LotAttachmentRecord[];
  }> {
    const fd = new FormData();
    for (const f of files) fd.append("files", f);
    return request(`/api/lots/${lotId}/attachments/${kind}`, {
      method: "POST",
      body: fd,
    });
  },

  deleteAttachment(
    attachmentId: number
  ): Promise<{ ok: boolean; attachments: LotAttachmentRecord[] }> {
    return request(`/api/attachments/${attachmentId}`, { method: "DELETE" });
  },

  getAttachmentUrl(attachmentId: number, download = false): string {
    return `/api/attachments/${attachmentId}/file${download ? "?download=1" : ""}`;
  },

  getExcelAttachmentPreview(attachmentId: number): Promise<ExcelPreviewResponse> {
    return request<ExcelPreviewResponse>(
      `/api/attachments/${attachmentId}/excel-preview`
    );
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

  getFolders(): Promise<{ folders: FolderRecord[] }> {
    return request<{ folders: FolderRecord[] }>("/api/folders");
  },

  createFolder(payload: {
    name: string;
    description?: string;
  }): Promise<{ folder: FolderRecord }> {
    return request("/api/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },

  updateFolder(
    id: number,
    payload: { name?: string; description?: string }
  ): Promise<{ folder: FolderRecord }> {
    return request(`/api/folders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },

  deleteFolder(id: number): Promise<{ ok: boolean }> {
    return request(`/api/folders/${id}`, { method: "DELETE" });
  },

  getFolderCandidates(
    folderId: number,
    search = ""
  ): Promise<{ items: FolderCandidateLot[] }> {
    const sp = new URLSearchParams();
    if (search.trim()) sp.set("search", search.trim());
    return request(`/api/folders/${folderId}/candidates?${sp.toString()}`);
  },

  addLotsToFolder(
    folderId: number,
    lotIds: number[]
  ): Promise<{ ok: boolean; addedCount: number; folder: FolderRecord }> {
    return request(`/api/folders/${folderId}/lots`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lotIds }),
    });
  },

  removeLotFromFolder(
    folderId: number,
    lotId: number
  ): Promise<{ ok: boolean; folder: FolderRecord }> {
    return request(`/api/folders/${folderId}/lots/${lotId}`, {
      method: "DELETE",
    });
  },
};

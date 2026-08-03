async function request(path, options) {
  const res = await fetch(path, options);
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = body.detail || detail;
    } catch {
      /* ignore */
    }
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export function getStats() {
  return request("/api/stats");
}

export function getAnalytics(start, end) {
  const params = new URLSearchParams();
  if (start) params.set("start", start);
  if (end) params.set("end", end);
  const qs = params.toString();
  return request(`/api/analytics${qs ? `?${qs}` : ""}`);
}

export function inspectImage(file, boardValue) {
  const form = new FormData();
  form.append("file", file);
  form.append("board_value", String(boardValue));
  return request("/api/inspect", { method: "POST", body: form });
}

export function inspectBatch(zipFile, boardValue) {
  const form = new FormData();
  form.append("file", zipFile);
  form.append("board_value", String(boardValue));
  return request("/api/batch", { method: "POST", body: form });
}

export function getInspections(limit = 200, status, q, start, end) {
  const params = new URLSearchParams();
  params.set("limit", String(limit));
  if (status) params.set("status", status);
  if (q) params.set("q", q);
  if (start) params.set("start", start);
  if (end) params.set("end", end);
  return request(`/api/inspections?${params.toString()}`);
}

export function deleteInspection(id) {
  return request(`/api/inspections/${id}`, { method: "DELETE" });
}

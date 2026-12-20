const API =
  import.meta.env.VITE_API_URL ??
  (import.meta.env.DEV ? "http://localhost:4000" : "");

async function request(path: string, options: RequestInit = {}) {
  const res = await fetch(`${API}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: "Request failed" }));
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  health: () => request("/api/health"),
  login: (email: string, password: string) => request("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  logout: () => request("/api/auth/logout", { method:"POST" }),
  register: (data: any) => request("/api/auth/register", { method: "POST", body: JSON.stringify(data) }),
  me: () => request("/api/auth/me"),
  savePreferences: (data:{pedestrianProfile:string;weatherScenario:string}) => request("/api/auth/preferences",{method:"PUT",body:JSON.stringify(data)}),
  publicProjects: () => request("/api/public/projects"),
  publicCorridor: (projectId?:string) => request(`/api/public/corridor${projectId?`?projectId=${encodeURIComponent(projectId)}`:""}`),
  routes: (params: URLSearchParams) => request(`/api/routes?${params}`),
  weather: (scenario: string) => request(`/api/weather?scenario=${scenario}`),
  report: (data: any) => request("/api/reports", { method: "POST", body: JSON.stringify(data) }),
  exportReport: (data:{projectId:string;fileName:string;pdfBase64:string}) => request("/api/reports/export",{method:"POST",body:JSON.stringify(data)}),
  projects: () => request("/api/projects"),
  project: (id: string) => request(`/api/projects/${id}`),
  draft: (id:string) => request(`/api/projects/${id}/draft`),
  saveDraft: (id:string,data:any) => request(`/api/projects/${id}/draft`,{method:"PUT",body:JSON.stringify(data)}),
  publish: (id:string,summary:string) => request(`/api/projects/${id}/publish`,{method:"POST",body:JSON.stringify({summary})}),
  versions: (id:string) => request(`/api/projects/${id}/versions`),
  activity: (id:string) => request(`/api/projects/${id}/activity`),
  createProject: (data: any) => request("/api/projects", { method: "POST", body: JSON.stringify(data) }),
  zones: (id: string) => request(`/api/projects/${id}/zones`),
  createZone: (id: string, data: any) => request(`/api/projects/${id}/zones`, { method: "POST", body: JSON.stringify(data) }),
  updateZone: (id: string, data: any) => request(`/api/zones/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteZone: (id: string) => request(`/api/zones/${id}`, { method: "DELETE" }),
  simulations: (id: string) => request(`/api/projects/${id}/simulations`),
  runSimulation: (data: any) => request("/api/simulations", { method: "POST", body: JSON.stringify(data) }),
  engineers: () => request("/api/admin/engineers"),
  approveEngineer: (id: string, approved: boolean) => request(`/api/admin/engineers/${id}/approve`, { method: "PATCH", body: JSON.stringify({ approved }) }),
  reports: () => request("/api/admin/reports"),
  updateReport: (id: string, verificationStatus: string,note?:string) => request(`/api/admin/reports/${id}`, { method: "PATCH", body: JSON.stringify({ verificationStatus,note }) }),
};

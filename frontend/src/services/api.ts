const API = "http://localhost:4000";

async function request(path: string, options: RequestInit = {}) {
  const token = localStorage.getItem("pw_token");
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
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
  register: (data: any) => request("/api/auth/register", { method: "POST", body: JSON.stringify(data) }),
  me: () => request("/api/auth/me"),
  routes: (params: URLSearchParams) => request(`/api/routes?${params}`),
  weather: (scenario: string) => request(`/api/weather?scenario=${scenario}`),
  report: (data: any) => request("/api/reports", { method: "POST", body: JSON.stringify(data) }),
  projects: () => request("/api/projects"),
  project: (id: string) => request(`/api/projects/${id}`),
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
  updateReport: (id: string, verificationStatus: string) => request(`/api/admin/reports/${id}`, { method: "PATCH", body: JSON.stringify({ verificationStatus }) }),
};

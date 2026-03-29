const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

async function request(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, options);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || "Request failed");
  }

  return data;
}

export async function registerUser(payload) {
  return request("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function loginUser(payload) {
  return request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function getProfile(token) {
  return request("/api/auth/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function fetchTranscriptions(token) {
  return request("/api/transcriptions", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function fetchFilteredTranscriptions(token, filters) {
  const params = new URLSearchParams();
  Object.entries(filters || {}).forEach(([key, value]) => {
    if (value) {
      params.set(key, value);
    }
  });

  const query = params.toString();
  return request(`/api/transcriptions${query ? `?${query}` : ""}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function createTranscription(token, formData) {
  return request("/api/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
}

export async function updateTranscription(token, id, payload) {
  return request(`/api/transcriptions/${id}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

export function buildAssetUrl(path) {
  return `${API_URL}${path}`;
}

export async function fetchCommands(token) {
  return request("/api/commands", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function createManagedUser(token, payload) {
  return request("/api/admin/users", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminUsers(token) {
  return request("/api/admin/users", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteManagedUser(token, id) {
  return request(`/api/admin/users/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function fetchAdminCommands(token) {
  return request("/api/admin/commands", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function createAdminCommand(token, payload) {
  return request("/api/admin/commands", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

export async function deleteAdminCommand(token, id) {
  return request(`/api/admin/commands/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function fetchAudioBlob(token, path) {
  const response = await fetch(`${API_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || data.msg || "Audio request failed");
  }

  return response.blob();
}

export async function deleteTranscription(token, id) {
  return request(`/api/transcriptions/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

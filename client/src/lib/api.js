const BASE = '/api';

export async function api(path, options = {}) {
  const token = localStorage.getItem('token');
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(BASE + path, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/')) {
      window.dispatchEvent(new CustomEvent('auth-expired'));
    }
    throw new Error((data && data.message) || '请求失败，请稍后再试');
  }
  return data;
}

export function get(path) {
  return api(path);
}

export function post(path, body) {
  return api(path, { method: 'POST', body });
}

export function patch(path, body) {
  return api(path, { method: 'PATCH', body });
}

export function del(path) {
  return api(path, { method: 'DELETE' });
}

export function qs(params) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '' || value === '全部') return;
    search.append(key, value);
  });
  const str = search.toString();
  return str ? `?${str}` : '';
}

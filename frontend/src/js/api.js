const DEFAULT_API_BASE =
  window.BUFFETMAX_API_URL ||
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:3001/api'
    : '/api');

export function getToken() {
  return localStorage.getItem('buffetmax_token');
}

export function setSession(token, user) {
  localStorage.setItem('buffetmax_token', token);
  localStorage.setItem('buffetmax_user', JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem('buffetmax_token');
  localStorage.removeItem('buffetmax_user');
}

export function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem('buffetmax_user') || 'null');
  } catch {
    return null;
  }
}

export async function apiFetch(path, options = {}, { auth = true } = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  if (auth) {
    const token = getToken();
    if (!token) {
      window.location.href = 'index.html';
      throw new Error('Sessão não encontrada.');
    }
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${DEFAULT_API_BASE}${path}`, {
    ...options,
    headers
  });

  if (res.status === 401 && auth) {
    clearSession();
    window.location.href = 'index.html';
    throw new Error('Sessão expirada. Faça login novamente.');
  }

  if (res.status === 204) {
    return null;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detailMsg = Array.isArray(data.details) && data.details[0]?.message ? data.details[0].message : '';
    const msg = detailMsg || data.error || 'Erro ao comunicar com o servidor.';
    throw new Error(msg);
  }
  return data;
}

export function parseBRLInput(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  const raw = String(value ?? '').trim().replace(/[R$\s]/g, '');
  if (!raw) return NaN;
  // Se contém vírgula, assume formato pt-BR (1.500,50 -> 1500.50)
  const normalized = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : NaN;
}

export function formatBRL(value) {
  return Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatDateBR(isoDate) {
  if (!isoDate) return '-';
  const [y, m, d] = String(isoDate).slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function withLoading(button, asyncFn, loadingText = 'Salvando...') {
  if (!button || button.disabled) return;
  const originalHtml = button.innerHTML;
  button.disabled = true;
  button.classList.add('opacity-60', 'cursor-not-allowed');
  button.textContent = loadingText;
  try {
    return await asyncFn();
  } finally {
    button.disabled = false;
    button.classList.remove('opacity-60', 'cursor-not-allowed');
    button.innerHTML = originalHtml;
  }
}

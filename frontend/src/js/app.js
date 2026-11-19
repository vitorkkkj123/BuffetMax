import { apiFetch, clearSession, escapeHtml, formatBRL, formatDateBR, getStoredUser, parseBRLInput, withLoading } from './api.js';

const STATUS_CONFIG = {
  ORÇADO: { label: 'Orçado', badge: 'bg-stone-100 text-stone-700 border-stone-300' },
  SINAL_PAGO: { label: 'Sinal Pago', badge: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  SEMANA_EVENTO: { label: 'Semana do Evento', badge: 'bg-amber-50 text-amber-800 border-amber-200' },
  CONCLUIDO: { label: 'Concluído', badge: 'bg-stone-900 text-white border-stone-900' }
};

const ROLE_LABELS = {
  GARCOM: 'Garçom',
  COZINHA: 'Cozinha',
  BARMAN: 'Barman'
};

const PAYMENT_METHOD_LABELS = {
  PIX: 'PIX',
  CARTAO: 'Cartão',
  DINHEIRO: 'Dinheiro',
  TRANSFERENCIA: 'Transferência'
};

const ASSIGNMENT_STATUS_LABELS = {
  PENDENTE: 'Pendente',
  CONFIRMADO: 'Confirmado',
  RECUSADO: 'Recusado'
};

const VALID_SCREENS = new Set(['pipeline', 'orcamento', 'ficha', 'escala']);

const ICONS = {
  alert: `<svg class="w-4 h-4 shrink-0 inline-block align-text-bottom" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
  calendar: `<svg class="w-3.5 h-3.5 shrink-0 inline-block align-text-bottom text-stone-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
  pin: `<svg class="w-3.5 h-3.5 shrink-0 inline-block align-text-bottom text-stone-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`,
  users: `<svg class="w-3.5 h-3.5 shrink-0 inline-block align-text-bottom" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  fileText: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><line x1="10" y1="9" x2="8" y2="9"/></svg>`,
  link: `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
  check: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`,
  creditCard: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>`
};

function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function persistNavState(screen, eventId) {
  try {
    sessionStorage.setItem('buffetmax_screen', screen);
    if (eventId) sessionStorage.setItem('buffetmax_event_id', eventId);
    const params = new URLSearchParams();
    params.set('screen', screen);
    if (eventId) params.set('event', eventId);
    window.history.replaceState(null, '', `#${params.toString()}`);
  } catch {
    // Ignore storage/history restrictions
  }
}

function restoreNavState() {
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const screenFromHash = hashParams.get('screen');
  const eventFromHash = hashParams.get('event');
  const screenFromStorage = sessionStorage.getItem('buffetmax_screen');
  const eventFromStorage = sessionStorage.getItem('buffetmax_event_id');

  const screen = VALID_SCREENS.has(screenFromHash)
    ? screenFromHash
    : VALID_SCREENS.has(screenFromStorage)
      ? screenFromStorage
      : 'pipeline';
  const eventId = eventFromHash || eventFromStorage || null;
  return { screen, eventId };
}

let eventsCache = [];
let staffPool = [];
let packagesCache = [];
let selectedPackageId = null;
let currentFilter = 'ALL';
let selectedEventId = null;
let toastTimer = null;

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.remove('opacity-0');
  toast.classList.add('opacity-100');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('opacity-100');
    toast.classList.add('opacity-0');
  }, 2600);
}

function fallbackCopyText(text) {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '-9999px';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}

async function copyText(text, msg) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(msg);
      return;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  if (fallbackCopyText(text)) {
    showToast(msg);
  } else {
    showToast('Não foi possível copiar automaticamente. Copie o texto manualmente.');
  }
}

function renderErrorCard(container, message, onRetry) {
  container.innerHTML = `
    <div role="alert" class="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-center space-y-3">
      <p class="text-sm font-bold text-rose-800 inline-flex items-center justify-center gap-1.5">${ICONS.alert} <span>${escapeHtml(message)}</span></p>
      <div>
        <button type="button" class="retry-btn min-h-[44px] px-4 py-2 bg-white border border-rose-200 hover:bg-rose-100/50 text-rose-800 font-bold text-xs rounded-xl transition">
          Tentar novamente
        </button>
      </div>
    </div>
  `;
  container.querySelector('.retry-btn')?.addEventListener('click', onRetry);
}

function renderSkeletonCards(container, count = 3) {
  container.innerHTML = Array.from({ length: count })
    .map(
      () => `
      <div class="bg-white border border-stone-200 rounded-2xl p-5 space-y-3 animate-pulse">
        <div class="flex justify-between">
          <div class="h-5 w-24 bg-stone-200 rounded-full"></div>
          <div class="h-5 w-20 bg-stone-200 rounded"></div>
        </div>
        <div class="h-5 w-2/3 bg-stone-200 rounded"></div>
        <div class="h-3 w-1/2 bg-stone-100 rounded"></div>
        <div class="h-8 w-full bg-stone-100 rounded-xl"></div>
      </div>`
    )
    .join('');
}

async function navigate(screen, eventId = null) {
  if (!VALID_SCREENS.has(screen)) screen = 'pipeline';
  if (eventId) selectedEventId = eventId;
  persistNavState(screen, selectedEventId);

  document.querySelectorAll('.screen').forEach((el) => el.classList.add('hidden'));
  document.getElementById(`screen-${screen}`).classList.remove('hidden');

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    const active = btn.dataset.nav === screen;
    btn.className = active
      ? 'nav-btn min-h-[36px] px-3.5 py-1.5 rounded-lg transition bg-white text-stone-900 font-bold shadow-sm'
      : 'nav-btn min-h-[36px] px-3.5 py-1.5 rounded-lg transition text-stone-600 hover:text-stone-900';
  });

  document.querySelectorAll('.mob-nav-btn').forEach((btn) => {
    const active = btn.dataset.nav === screen;
    btn.className = active
      ? 'mob-nav-btn flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold text-amber-700 bg-amber-50/70 border-t-2 border-amber-600'
      : 'mob-nav-btn flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-stone-500';
  });

  if (screen === 'pipeline') await loadAndRenderPipeline();
  if (screen === 'orcamento') await loadAndRenderCalculator();
  if (screen === 'ficha') await loadAndRenderFicha();
  if (screen === 'escala') await loadAndRenderEscala();
}

// ==================== PIPELINE ====================
async function loadAndRenderPipeline() {
  const listEl = document.getElementById('pipeline-list');
  renderSkeletonCards(listEl, 2);

  try {
    const { events } = await apiFetch('/events');
    eventsCache = events;
    if (!selectedEventId && events.length > 0) selectedEventId = events[0].id;
    renderPipeline();
  } catch (err) {
    renderErrorCard(listEl, err.message || 'Não foi possível carregar os eventos.', loadAndRenderPipeline);
  }
}

function renderPipeline() {
  const activeEvents = eventsCache.filter((e) => e.status !== 'CONCLUIDO');
  const balanceToReceive = activeEvents.reduce((acc, e) => acc + Math.max(0, e.totalValue - e.depositPaid), 0);
  const openSlots = activeEvents.reduce((acc, e) => {
    const slots = e.slotsWaiter + e.slotsKitchen + e.slotsBar;
    return acc + Math.max(0, slots - (e.confirmedStaffCount || 0));
  }, 0);

  document.getElementById('pipeline-kpis').innerHTML = `
    <div class="bg-white border border-stone-200 rounded-2xl p-3 sm:p-4 shadow-[0_1px_3px_rgba(28,25,23,0.03)]">
      <p class="text-[10px] font-bold text-stone-500 uppercase tracking-wider">Ativos</p>
      <p class="font-display text-lg sm:text-xl font-bold text-stone-900 mt-0.5">${activeEvents.length} <span class="font-sans text-xs font-medium text-stone-500">eventos</span></p>
    </div>
    <div class="bg-white border border-stone-200 rounded-2xl p-3 sm:p-4 shadow-[0_1px_3px_rgba(28,25,23,0.03)]">
      <p class="text-[10px] font-bold text-stone-500 uppercase tracking-wider">A Receber</p>
      <p class="font-display text-lg sm:text-xl font-bold text-amber-700 mt-0.5 truncate">${formatBRL(balanceToReceive)}</p>
    </div>
    <div class="bg-white border border-stone-200 rounded-2xl p-3 sm:p-4 shadow-[0_1px_3px_rgba(28,25,23,0.03)]">
      <p class="text-[10px] font-bold text-stone-500 uppercase tracking-wider">Vagas Abertas</p>
      <p class="font-display text-lg sm:text-xl font-bold ${openSlots > 0 ? 'text-rose-700' : 'text-emerald-700'} mt-0.5">${openSlots} <span class="font-sans text-xs font-medium text-stone-500">vagas</span></p>
    </div>
  `;

  const filters = [
    { key: 'ALL', label: `Todos (${eventsCache.length})` },
    { key: 'ORÇADO', label: 'Orçado' },
    { key: 'SINAL_PAGO', label: 'Sinal Pago' },
    { key: 'SEMANA_EVENTO', label: 'Semana do Evento' },
    { key: 'CONCLUIDO', label: 'Concluído' }
  ];

  const filtersEl = document.getElementById('pipeline-filters');
  filtersEl.innerHTML = filters
    .map(
      (f) => `<button type="button" data-filter="${f.key}" class="filter-pill min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition ${currentFilter === f.key ? 'bg-stone-900 text-white border-stone-900 shadow-sm' : 'bg-white text-stone-600 border-stone-200 hover:border-stone-300'}">${f.label}</button>`
    )
    .join('');

  filtersEl.querySelectorAll('.filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentFilter = btn.dataset.filter;
      renderPipeline();
    });
  });

  const q = document.getElementById('pipeline-search').value.trim().toLowerCase();
  const filtered = eventsCache.filter((e) => {
    const matchStatus = currentFilter === 'ALL' || e.status === currentFilter;
    const matchQuery = !q || e.title.toLowerCase().includes(q) || e.clientName.toLowerCase().includes(q) || e.location.toLowerCase().includes(q);
    return matchStatus && matchQuery;
  });

  const listEl = document.getElementById('pipeline-list');
  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="bg-white border border-dashed border-stone-300 rounded-2xl p-8 text-center space-y-3">
        <p class="text-sm font-semibold text-stone-700">Nenhum evento encontrado</p>
        <p class="text-xs text-stone-500">Ajuste os filtros ou crie um novo orçamento para começar.</p>
        <button type="button" id="empty-new-quote" class="min-h-[44px] bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl transition">
          + Novo Orçamento
        </button>
      </div>`;
    listEl.querySelector('#empty-new-quote')?.addEventListener('click', () => navigate('orcamento'));
    return;
  }

  listEl.innerHTML = filtered
    .map((ev) => {
      const st = STATUS_CONFIG[ev.status] || STATUS_CONFIG.ORÇADO;
      const balance = Math.max(0, ev.totalValue - ev.depositPaid);
      const pct = ev.totalValue > 0 ? Math.min(100, Math.round((ev.depositPaid / ev.totalValue) * 100)) : 0;
      const totalSlots = ev.slotsWaiter + ev.slotsKitchen + ev.slotsBar;
      const confirmed = ev.confirmedStaffCount || 0;

      return `
        <article class="bg-white border border-stone-200 hover:border-stone-300 rounded-2xl p-4 sm:p-5 shadow-[0_1px_3px_rgba(28,25,23,0.03)] space-y-3.5 transition">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${st.badge}">${st.label}</span>
                <span class="text-xs font-semibold text-stone-500 inline-flex items-center gap-1">${ICONS.calendar} ${formatDateBR(ev.eventDate)}</span>
              </div>
              <h3 class="font-display text-base sm:text-lg font-bold text-stone-900 mt-1.5 truncate">${escapeHtml(ev.title)}</h3>
              <p class="text-xs text-stone-500 mt-0.5">${escapeHtml(ev.location)} • ${ev.guestsCount} conv.</p>
            </div>
            <div class="text-right shrink-0">
              <p class="text-[11px] font-medium text-stone-400">Total</p>
              <p class="text-base font-extrabold text-stone-900">${formatBRL(ev.totalValue)}</p>
            </div>
          </div>

          <div class="bg-canvas border border-stone-200/70 rounded-xl p-3 space-y-1.5">
            <div class="flex justify-between text-[11px]">
              <span class="text-emerald-700 font-semibold">Pago: ${formatBRL(ev.depositPaid)} (${pct}%)</span>
              <span class="text-stone-600 font-semibold">Saldo: ${formatBRL(balance)}</span>
            </div>
            <div class="w-full h-2 bg-stone-200 rounded-full overflow-hidden">
              <div class="h-full bg-emerald-600 rounded-full transition-all" style="width:${pct}%"></div>
            </div>
          </div>

          <div class="flex items-center justify-between gap-2 pt-0.5">
            <span class="text-xs font-semibold inline-flex items-center gap-1.5 ${confirmed < totalSlots ? 'text-amber-700' : 'text-emerald-700'}">
              ${ICONS.users} <span>Equipe: ${confirmed}/${totalSlots}</span>
            </span>
            <div class="flex gap-2">
              <button type="button" data-go-escala="${ev.id}" class="min-h-[40px] px-3.5 py-1.5 text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl transition">
                Escala
              </button>
              <button type="button" data-go-ficha="${ev.id}" class="min-h-[40px] px-4 py-1.5 text-xs font-bold bg-stone-900 hover:bg-stone-800 text-white rounded-xl transition">
                Abrir Ficha →
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  listEl.querySelectorAll('[data-go-escala]').forEach((b) => b.addEventListener('click', () => navigate('escala', b.dataset.goEscala)));
  listEl.querySelectorAll('[data-go-ficha]').forEach((b) => b.addEventListener('click', () => navigate('ficha', b.dataset.goFicha)));
}

// ==================== CALCULADORA & PACOTES ====================
async function loadAndRenderCalculator() {
  const listEl = document.getElementById('calc-packages-list');
  try {
    const { packages } = await apiFetch('/packages');
    packagesCache = packages;
    if (!selectedPackageId || !packagesCache.some((p) => p.id === selectedPackageId)) {
      selectedPackageId = packagesCache[0]?.id || null;
    }
    renderPackagesList();
    updateCalculatorUI();
  } catch (err) {
    listEl.innerHTML = `<p class="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">${escapeHtml(err.message || 'Erro ao carregar pacotes.')}</p>`;
  }
}

function renderPackagesList() {
  const listEl = document.getElementById('calc-packages-list');
  if (packagesCache.length === 0) {
    listEl.innerHTML = `
      <div class="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
        Nenhum pacote cadastrado. Clique em <strong>"Gerenciar Pacotes"</strong> acima para criar seu primeiro cardápio.
      </div>`;
    return;
  }

  listEl.innerHTML = packagesCache
    .map((p) => {
      const checked = p.id === selectedPackageId;
      return `
        <label class="min-h-[52px] flex items-center justify-between gap-3 p-3 border rounded-xl cursor-pointer transition ${checked ? 'border-amber-500 bg-amber-50/50 shadow-sm' : 'border-stone-200 hover:border-stone-300 bg-white'}">
          <div class="flex items-center gap-3 min-w-0">
            <input type="radio" name="calc-pkg" value="${p.pricePerGuest}" data-id="${p.id}" data-name="${escapeHtml(p.name)}" ${checked ? 'checked' : ''} class="w-4 h-4 accent-amber-600 shrink-0" />
            <div class="min-w-0">
              <p class="text-xs font-bold text-stone-900 truncate">${escapeHtml(p.name)}</p>
              ${p.description ? `<p class="text-[11px] text-stone-500 truncate">${escapeHtml(p.description)}</p>` : ''}
            </div>
          </div>
          <span class="text-xs font-extrabold text-stone-800 whitespace-nowrap">${formatBRL(p.pricePerGuest)}/p</span>
        </label>`;
    })
    .join('');

  listEl.querySelectorAll('input[name="calc-pkg"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      selectedPackageId = radio.dataset.id;
      renderPackagesList();
      updateCalculatorUI();
    });
  });
}

function renderPackagesModal() {
  const modalList = document.getElementById('packages-modal-list');
  if (packagesCache.length === 0) {
    modalList.innerHTML = `<p class="py-5 text-center text-stone-400">Nenhum pacote cadastrado ainda.</p>`;
    return;
  }
  modalList.innerHTML = packagesCache
    .map(
      (p) => `
      <div class="py-3 flex items-center justify-between gap-3">
        <div class="min-w-0">
          <p class="font-bold text-stone-900 truncate">${escapeHtml(p.name)} — <span class="text-amber-700">${formatBRL(p.pricePerGuest)}/p</span></p>
          ${p.description ? `<p class="text-[11px] text-stone-500 truncate">${escapeHtml(p.description)}</p>` : ''}
        </div>
        <button type="button" data-del-pkg="${p.id}" aria-label="Remover pacote ${escapeHtml(p.name)}" class="min-w-[36px] min-h-[36px] flex items-center justify-center text-sm text-rose-600 font-bold rounded-xl hover:bg-rose-50 transition">&times;</button>
      </div>`
    )
    .join('');

  modalList.querySelectorAll('[data-del-pkg]').forEach((btn) => {
    btn.addEventListener('click', () =>
      withLoading(
        btn,
        async () => {
          try {
            await apiFetch(`/packages/${btn.dataset.delPkg}`, { method: 'DELETE' });
            showToast('Pacote removido!');
            await loadAndRenderCalculator();
            renderPackagesModal();
          } catch (err) {
            showToast(err.message);
          }
        },
        '...'
      )
    );
  });
}

let dateCheckTimer = null;
let dateCheckController = null;

function getCalcData() {
  const clientName = document.getElementById('calc-client').value.trim();
  const clientPhone = document.getElementById('calc-phone').value.trim();
  const eventDate = document.getElementById('calc-date').value;
  const type = document.getElementById('calc-type').value;
  const location = document.getElementById('calc-location').value.trim();
  const rawGuests = Number(document.getElementById('calc-guests-input').value || document.getElementById('calc-guests').value || 100);
  const guestsCount = Number.isFinite(rawGuests) && rawGuests >= 1 ? Math.round(rawGuests) : 1;
  const pkg = document.querySelector('input[name="calc-pkg"]:checked');
  const pricePerGuest = pkg ? Number(pkg.value) : 0;
  const packageName = pkg ? pkg.dataset.name : 'Personalizado';

  let extrasPerGuest = 0;
  let extrasFixed = 0;
  const extras = [];
  document.querySelectorAll('.calc-extra:checked').forEach((chk) => {
    const val = Number(chk.value);
    if (chk.dataset.mode === 'per_guest') extrasPerGuest += val;
    else extrasFixed += val;
    extras.push({ label: chk.dataset.label, amount: val });
  });

  const extrasTotal = extrasPerGuest * guestsCount + extrasFixed;
  const totalValue = guestsCount * pricePerGuest + extrasTotal;
  const depositPct = Number(document.getElementById('calc-signal-pct').value);
  const signalVal = Number((totalValue * depositPct).toFixed(2));
  const balanceVal = Number((totalValue - signalVal).toFixed(2));

  return { clientName, clientPhone, eventDate, type, location, guestsCount, packageName, pricePerGuest, extras, extrasTotal, depositPct, totalValue, signalVal, balanceVal };
}

function updateCalculatorUI() {
  const d = getCalcData();
  document.getElementById('calc-summary-guests').textContent = `${d.guestsCount} conv.`;
  document.getElementById('calc-total').textContent = formatBRL(d.totalValue);
  document.getElementById('calc-per-guest').textContent = `${formatBRL(d.guestsCount > 0 ? d.totalValue / d.guestsCount : 0)} por convidado`;
  document.getElementById('calc-signal-val').textContent = formatBRL(d.signalVal);
  document.getElementById('calc-balance-val').textContent = formatBRL(d.balanceVal);

  const warnEl = document.getElementById('calc-date-warning');
  clearTimeout(dateCheckTimer);
  if (dateCheckController) {
    dateCheckController.abort();
    dateCheckController = null;
  }

  if (!d.eventDate) {
    warnEl.classList.add('hidden');
    return;
  }

  const todayISO = getTodayISO();
  const isPastDate = d.eventDate < todayISO;

  dateCheckTimer = setTimeout(async () => {
    dateCheckController = new AbortController();
    const warnings = [];
    if (isPastDate) {
      warnings.push('Atenção: a data escolhida já passou.');
    }
    try {
      const { hasConflict, conflicts } = await apiFetch(`/events/check-date?date=${encodeURIComponent(d.eventDate)}`, {
        signal: dateCheckController.signal
      });
      if (hasConflict) {
        warnings.push(`Atenção: já existe evento confirmado nesta data (${conflicts[0].title}).`);
      }
    } catch {
      // Ignore abort or transient check errors
    }

    if (warnings.length > 0) {
      warnEl.textContent = warnings.join(' ');
      warnEl.classList.remove('hidden');
    } else {
      warnEl.classList.add('hidden');
    }
  }, 250);
}

// ==================== FICHA TÉCNICA ====================
function populateSelect(selectId) {
  const sel = document.getElementById(selectId);
  if (eventsCache.length === 0) {
    sel.innerHTML = `<option value="">Nenhum evento cadastrado</option>`;
    return;
  }
  sel.innerHTML = eventsCache.map((e) => `<option value="${e.id}" ${e.id === selectedEventId ? 'selected' : ''}>${formatDateBR(e.eventDate)} — ${escapeHtml(e.title)}</option>`).join('');
}

async function loadAndRenderFicha() {
  const container = document.getElementById('ficha-content');
  renderSkeletonCards(container, 2);

  try {
    if (eventsCache.length === 0) {
      const res = await apiFetch('/events');
      eventsCache = res.events;
    }
    if (!selectedEventId && eventsCache.length > 0) selectedEventId = eventsCache[0].id;
    populateSelect('ficha-event-select');

    if (!selectedEventId) {
      container.innerHTML = `
        <div class="bg-white border border-dashed border-stone-300 rounded-2xl p-8 text-center space-y-3">
          <p class="text-sm font-semibold text-stone-700">Nenhum evento disponível</p>
          <p class="text-xs text-stone-500">Crie um orçamento primeiro para visualizar a ficha técnica.</p>
          <button type="button" id="ficha-empty-cta" class="min-h-[44px] bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl transition">
            + Criar Orçamento
          </button>
        </div>`;
      container.querySelector('#ficha-empty-cta')?.addEventListener('click', () => navigate('orcamento'));
      return;
    }

    const { event: ev, quotes, payments = [] } = await apiFetch(`/events/${selectedEventId}`);
    const balance = Math.max(0, Number((ev.totalValue - ev.depositPaid).toFixed(2)));
    const pct = ev.totalValue > 0 ? Math.min(100, Math.round((ev.depositPaid / ev.totalValue) * 100)) : 0;
    const signalPct = quotes[0]?.depositPercentage ?? 0.5;
    const signalPctLabel = Math.round(signalPct * 100);
    const signalAmount = Number(Math.min(balance, ev.totalValue * signalPct).toFixed(2));
    const contractUrl = ev.publicToken
      ? `${window.location.origin}${window.location.pathname.replace('app.html', 'contrato.html')}?token=${ev.publicToken}`
      : '';

    container.innerHTML = `
      <article class="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(28,25,23,0.03)] space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="font-display text-xl font-bold text-stone-900">${escapeHtml(ev.title)}</h3>
            <p class="text-xs text-stone-500 mt-0.5">Cliente: <strong class="text-stone-700">${escapeHtml(ev.clientName)}</strong> • ${escapeHtml(ev.clientPhone || '-')}</p>
          </div>
          <div>
            <label for="ficha-status-select" class="sr-only">Alterar status do evento</label>
            <select id="ficha-status-select" class="min-h-[40px] text-xs font-bold border border-stone-300 rounded-xl px-3 py-1.5 bg-canvas text-stone-800 focus:border-amber-600 focus:outline-none">
              ${Object.entries(STATUS_CONFIG).map(([k, v]) => `<option value="${k}" ${ev.status === k ? 'selected' : ''}>Status: ${v.label}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div class="bg-canvas border border-stone-200/70 p-3 rounded-xl"><p class="text-[10px] font-bold text-stone-400 uppercase tracking-wider">Data</p><p class="font-bold text-stone-900 mt-0.5">${formatDateBR(ev.eventDate)}</p></div>
          <div class="bg-canvas border border-stone-200/70 p-3 rounded-xl"><p class="text-[10px] font-bold text-stone-400 uppercase tracking-wider">Montagem / Início</p><p class="font-bold text-stone-900 mt-0.5">${ev.setupTime || '-'} / ${ev.startTime || '-'}</p></div>
          <div class="bg-canvas border border-stone-200/70 p-3 rounded-xl"><p class="text-[10px] font-bold text-stone-400 uppercase tracking-wider">Convidados</p><p class="font-bold text-stone-900 mt-0.5">${ev.guestsCount} pessoas</p></div>
          <div class="bg-canvas border border-stone-200/70 p-3 rounded-xl"><p class="text-[10px] font-bold text-stone-400 uppercase tracking-wider">Local</p><p class="font-bold text-stone-900 mt-0.5 truncate">${escapeHtml(ev.location)}</p></div>
        </div>
        ${contractUrl ? `
          <div class="flex flex-wrap gap-2 pt-1 no-print">
            <a href="${contractUrl}" target="_blank" rel="noopener noreferrer" class="min-h-[40px] inline-flex items-center justify-center gap-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-4 py-2 rounded-xl transition">${ICONS.fileText} <span>Abrir Contrato / PDF</span></a>
            <button type="button" id="btn-copy-contract" class="min-h-[40px] inline-flex items-center justify-center gap-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs px-4 py-2 rounded-xl transition">${ICONS.link} <span>Copiar Link do Contrato</span></button>
          </div>
        ` : ''}
      </article>

      <article class="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(28,25,23,0.03)] space-y-4">
        <div class="flex items-center justify-between">
          <h4 class="font-display text-base font-bold text-stone-900">Financeiro &amp; Extrato</h4>
          <span class="text-xs font-bold px-2.5 py-1 rounded-full bg-stone-100 text-stone-700">${pct}% quitado</span>
        </div>
        <div class="grid grid-cols-3 gap-2.5 text-center">
          <div class="bg-canvas p-3 rounded-xl border border-stone-200"><p class="text-[10px] font-semibold text-stone-500 uppercase">Total</p><p class="text-sm sm:text-base font-extrabold text-stone-900 mt-0.5">${formatBRL(ev.totalValue)}</p></div>
          <div class="bg-emerald-50 p-3 rounded-xl border border-emerald-200"><p class="text-[10px] font-semibold text-emerald-700 uppercase">Pago</p><p class="text-sm sm:text-base font-extrabold text-emerald-700 mt-0.5">${formatBRL(ev.depositPaid)}</p></div>
          <div class="bg-amber-50 p-3 rounded-xl border border-amber-200"><p class="text-[10px] font-semibold text-amber-800 uppercase">Saldo</p><p class="text-sm sm:text-base font-extrabold text-amber-800 mt-0.5">${formatBRL(balance)}</p></div>
        </div>
        ${balance > 0 ? `
          <div class="flex flex-wrap gap-2.5 no-print">
            ${ev.depositPaid === 0 ? `<button type="button" id="btn-pay-signal" class="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-2.5 px-4 rounded-xl transition">${ICONS.check} <span>Registrar Sinal (${signalPctLabel}%)</span></button>` : ''}
            <button type="button" id="btn-pay-full" class="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs py-2.5 px-4 rounded-xl transition">${ICONS.creditCard} <span>Quitar Saldo Restante</span></button>
          </div>
          <form id="new-payment-form" class="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-stone-100 no-print" novalidate>
            <input id="pay-amount" type="text" inputmode="decimal" required placeholder="Valor (ex: 500,00)" class="min-h-[44px] border border-stone-300 rounded-xl px-3 py-2 text-base sm:text-xs" />
            <select id="pay-method" class="min-h-[44px] border border-stone-300 rounded-xl px-3 py-2 text-base sm:text-xs bg-white">
              <option value="PIX">PIX</option>
              <option value="CARTAO">Cartão</option>
              <option value="DINHEIRO">Dinheiro</option>
              <option value="TRANSFERENCIA">Transferência</option>
            </select>
            <input id="pay-note" placeholder="Obs. (ex: 1ª parcela)" class="min-h-[44px] border border-stone-300 rounded-xl px-3 py-2 text-base sm:text-xs" />
            <button type="submit" class="min-h-[44px] bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl transition">+ Lançar Pagamento</button>
          </form>
        ` : ''}
        ${payments.length > 0 ? `
          <div class="border-t border-stone-100 pt-3 space-y-1.5 text-xs">
            <p class="font-bold text-stone-700">Lançamentos registrados</p>
            <div class="divide-y divide-stone-100">
              ${payments.map((p) => `
                <div class="py-2 flex items-center justify-between gap-2">
                  <span>${formatDateBR(p.paidAt)} • <strong>${escapeHtml(PAYMENT_METHOD_LABELS[p.method] || p.method)}</strong>${p.note ? ` — ${escapeHtml(p.note)}` : ''}</span>
                  <div class="flex items-center gap-2">
                    <strong class="text-emerald-700">${formatBRL(p.amount)}</strong>
                    <button type="button" data-del-payment="${p.id}" class="min-w-[40px] min-h-[40px] flex items-center justify-center text-base text-rose-600 font-bold rounded-xl hover:bg-rose-50 no-print" aria-label="Remover pagamento">&times;</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </article>

      <article class="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(28,25,23,0.03)] space-y-3">
        <h4 class="font-display text-base font-bold text-stone-900">Cardápio &amp; Observações</h4>
        <p class="text-xs text-stone-700 bg-canvas border border-stone-200/70 p-3.5 rounded-xl">${escapeHtml(ev.menuSummary || (quotes[0] ? `Pacote: ${quotes[0].packageName}` : 'Sem resumo de cardápio.'))}</p>
        <div>
          <label for="ficha-notes" class="block text-xs font-semibold text-stone-700 mb-1.5">Notas Operacionais</label>
          <textarea id="ficha-notes" rows="3" class="w-full border border-stone-300 rounded-xl p-3 text-base sm:text-xs text-stone-900 placeholder:text-stone-400 focus:border-amber-600 focus:outline-none" placeholder="Restrições alimentares, instruções de acesso...">${escapeHtml(ev.operationalNotes || '')}</textarea>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 no-print">
          <button type="button" id="btn-delete-event" class="min-h-[44px] bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-4 py-2.5 rounded-xl transition">Excluir Evento</button>
          <button type="button" id="btn-save-notes" class="min-h-[44px] bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold px-5 py-2.5 rounded-xl transition">Salvar Observações</button>
        </div>
      </article>
    `;

    let previousStatus = ev.status;
    const statusSelect = document.getElementById('ficha-status-select');
    statusSelect.addEventListener('change', async (e) => {
      const nextStatus = e.target.value;
      statusSelect.disabled = true;
      statusSelect.classList.add('opacity-60');
      try {
        await apiFetch(`/events/${ev.id}`, { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) });
        previousStatus = nextStatus;
        showToast('Status atualizado!');
        const res = await apiFetch('/events');
        eventsCache = res.events;
      } catch (err) {
        statusSelect.value = previousStatus;
        showToast(err.message);
      } finally {
        statusSelect.disabled = false;
        statusSelect.classList.remove('opacity-60');
      }
    });

    document.getElementById('btn-copy-contract')?.addEventListener('click', () => {
      const msg = `Olá *${ev.clientName}*! Segue o link da sua Proposta / Contrato em PDF do evento *${ev.title}* (${formatDateBR(ev.eventDate)}):\n${contractUrl}`;
      copyText(msg, 'Link do contrato copiado para o WhatsApp!');
    });

    const btnPaySignal = document.getElementById('btn-pay-signal');
    btnPaySignal?.addEventListener('click', () =>
      withLoading(btnPaySignal, async () => {
        try {
          await apiFetch(`/events/${ev.id}/payments`, {
            method: 'POST',
            body: JSON.stringify({ amount: signalAmount, method: 'PIX', note: `Sinal de reserva (${signalPctLabel}%)` })
          });
          const res = await apiFetch('/events');
          eventsCache = res.events;
          showToast('Sinal registrado no extrato!');
          await loadAndRenderFicha();
        } catch (err) {
          showToast(err.message);
        }
      })
    );

    const btnPayFull = document.getElementById('btn-pay-full');
    btnPayFull?.addEventListener('click', () =>
      withLoading(btnPayFull, async () => {
        try {
          await apiFetch(`/events/${ev.id}/payments`, {
            method: 'POST',
            body: JSON.stringify({ amount: balance, method: 'PIX', note: 'Quitação do saldo' })
          });
          const res = await apiFetch('/events');
          eventsCache = res.events;
          showToast('Saldo quitado!');
          await loadAndRenderFicha();
        } catch (err) {
          showToast(err.message);
        }
      })
    );

    const newPayForm = document.getElementById('new-payment-form');
    newPayForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const amount = parseBRLInput(document.getElementById('pay-amount').value);
      const method = document.getElementById('pay-method').value;
      const note = document.getElementById('pay-note').value.trim();

      if (!Number.isFinite(amount) || amount <= 0) {
        return showToast('Informe um valor de pagamento válido maior que zero.');
      }
      if (amount > balance) {
        return showToast(`O valor não pode ultrapassar o saldo restante (${formatBRL(balance)}).`);
      }

      const btn = newPayForm.querySelector('button[type="submit"]');
      await withLoading(btn, async () => {
        try {
          await apiFetch(`/events/${ev.id}/payments`, {
            method: 'POST',
            body: JSON.stringify({ amount, method, note })
          });
          const res = await apiFetch('/events');
          eventsCache = res.events;
          showToast('Pagamento lançado!');
          await loadAndRenderFicha();
        } catch (err) {
          showToast(err.message);
        }
      });
    });

    container.querySelectorAll('[data-del-payment]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!window.confirm('Tem certeza que deseja remover este pagamento do extrato?')) {
          return;
        }
        return withLoading(
          btn,
          async () => {
            try {
              await apiFetch(`/events/${ev.id}/payments/${btn.dataset.delPayment}`, { method: 'DELETE' });
              const res = await apiFetch('/events');
              eventsCache = res.events;
              showToast('Lançamento removido.');
              await loadAndRenderFicha();
            } catch (err) {
              showToast(err.message);
            }
          },
          '...'
        );
      });
    });

    const btnDeleteEvent = document.getElementById('btn-delete-event');
    btnDeleteEvent.addEventListener('click', () => {
      if (!window.confirm(`Tem certeza que deseja excluir o evento "${ev.title}"? Esta ação não pode ser desfeita.`)) {
        return;
      }
      return withLoading(
        btnDeleteEvent,
        async () => {
          try {
            await apiFetch(`/events/${ev.id}`, { method: 'DELETE' });
            eventsCache = eventsCache.filter((item) => item.id !== ev.id);
            selectedEventId = eventsCache[0]?.id || null;
            showToast('Evento excluído.');
            await navigate('pipeline');
          } catch (err) {
            showToast(err.message);
          }
        },
        'Excluindo...'
      );
    });

    const btnSaveNotes = document.getElementById('btn-save-notes');
    btnSaveNotes.addEventListener('click', () =>
      withLoading(btnSaveNotes, async () => {
        try {
          const operationalNotes = document.getElementById('ficha-notes').value;
          await apiFetch(`/events/${ev.id}`, { method: 'PATCH', body: JSON.stringify({ operationalNotes }) });
          showToast('Observações salvas!');
        } catch (err) {
          showToast(err.message);
        }
      })
    );
  } catch (err) {
    renderErrorCard(container, err.message || 'Erro ao carregar a ficha técnica.', loadAndRenderFicha);
  }
}

// ==================== ESCALA ====================
async function loadAndRenderEscala() {
  const container = document.getElementById('escala-content');
  renderSkeletonCards(container, 2);

  try {
    if (eventsCache.length === 0) {
      const res = await apiFetch('/events');
      eventsCache = res.events;
    }

    if (!selectedEventId && eventsCache.length > 0) selectedEventId = eventsCache[0].id;
    populateSelect('escala-event-select');

    if (!selectedEventId) {
      container.innerHTML = `
        <div class="bg-white border border-dashed border-stone-300 rounded-2xl p-8 text-center space-y-3">
          <p class="text-sm font-semibold text-stone-700">Nenhum evento disponível</p>
          <p class="text-xs text-stone-500">Crie um evento primeiro para gerenciar a escala de equipe.</p>
          <button type="button" id="escala-empty-cta" class="min-h-[44px] bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl transition">
            + Criar Orçamento
          </button>
        </div>`;
      container.querySelector('#escala-empty-cta')?.addEventListener('click', () => navigate('orcamento'));
      return;
    }

    const { event: ev, assignments } = await apiFetch(`/events/${selectedEventId}`);
    const staffRes = await apiFetch(`/staff?date=${encodeURIComponent(ev.eventDate)}&excludeEventId=${encodeURIComponent(ev.id)}`);
    staffPool = staffRes.staff;
    const totalSlots = ev.slotsWaiter + ev.slotsKitchen + ev.slotsBar;
    const confirmed = assignments.filter((a) => a.confirmationStatus === 'CONFIRMADO').length;

    container.innerHTML = `
      <article class="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(28,25,23,0.03)] space-y-4">
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0">
            <h3 class="font-display text-lg font-bold text-stone-900 truncate">${escapeHtml(ev.title)}</h3>
            <p class="text-xs text-stone-500 mt-0.5">Data: ${formatDateBR(ev.eventDate)} • Chegada: ${escapeHtml(ev.setupTime || '-')}</p>
          </div>
          <span id="escala-confirmed-badge" class="text-xs font-bold px-3 py-1 rounded-full shrink-0 ${confirmed >= totalSlots && totalSlots > 0 ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}">${confirmed}/${totalSlots} confirmados</span>
        </div>

        <div class="grid grid-cols-3 gap-2.5 text-center">
          ${[
            { key: 'slotsWaiter', label: 'Garçom', val: ev.slotsWaiter },
            { key: 'slotsKitchen', label: 'Cozinha', val: ev.slotsKitchen },
            { key: 'slotsBar', label: 'Barman', val: ev.slotsBar }
          ]
            .map(
              (s) => `
            <div class="bg-canvas border border-stone-200 rounded-xl p-3">
              <p class="text-[11px] font-bold text-stone-700">${s.label}</p>
              <div class="flex items-center justify-center gap-2 mt-2">
                <button type="button" data-slot-key="${s.key}" data-delta="-1" aria-label="Diminuir vagas de ${s.label}" class="slot-btn w-9 h-9 bg-white border border-stone-300 hover:bg-stone-100 rounded-lg text-sm font-bold transition">-</button>
                <span data-slot-val="${s.key}" class="text-base font-extrabold text-stone-900 min-w-[20px]">${s.val}</span>
                <button type="button" data-slot-key="${s.key}" data-delta="1" aria-label="Aumentar vagas de ${s.label}" class="slot-btn w-9 h-9 bg-white border border-stone-300 hover:bg-stone-100 rounded-lg text-sm font-bold transition">+</button>
              </div>
            </div>`
            )
            .join('')}
        </div>
      </article>

      <article class="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(28,25,23,0.03)] space-y-3.5">
        <h4 class="text-xs font-bold uppercase tracking-wider text-stone-500">Cadastrar Novo Profissional na Equipe</h4>
        <form id="new-staff-form" class="grid grid-cols-1 sm:grid-cols-4 gap-2.5" novalidate>
          <div>
            <label for="staff-name" class="sr-only">Nome do profissional</label>
            <input id="staff-name" required placeholder="Nome" class="w-full min-h-[44px] border border-stone-300 rounded-xl px-3 py-2 text-base sm:text-xs text-stone-900 focus:border-amber-600 focus:outline-none" />
          </div>
          <div>
            <label for="staff-role" class="sr-only">Função</label>
            <select id="staff-role" class="w-full min-h-[44px] border border-stone-300 rounded-xl px-3 py-2 text-base sm:text-xs bg-white text-stone-900 focus:border-amber-600 focus:outline-none">
              <option value="GARCOM">Garçom</option>
              <option value="COZINHA">Cozinha</option>
              <option value="BARMAN">Barman</option>
            </select>
          </div>
          <div>
            <label for="staff-phone" class="sr-only">WhatsApp</label>
            <input id="staff-phone" type="tel" required placeholder="WhatsApp (com DDD)" class="w-full min-h-[44px] border border-stone-300 rounded-xl px-3 py-2 text-base sm:text-xs text-stone-900 focus:border-amber-600 focus:outline-none" />
          </div>
          <button type="submit" class="min-h-[44px] bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs py-2 rounded-xl transition">+ Cadastrar</button>
        </form>
      </article>

      <article class="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(28,25,23,0.03)] space-y-3.5">
        <h4 class="text-xs font-bold uppercase tracking-wider text-stone-500">Escalar para este Evento</h4>
        <div class="flex gap-2">
          <label for="assign-staff-select" class="sr-only">Selecionar profissional</label>
          <select id="assign-staff-select" class="flex-1 min-w-0 min-h-[44px] border border-stone-300 rounded-xl px-3 py-2 text-base sm:text-xs bg-white text-stone-900 focus:border-amber-600 focus:outline-none">
            ${staffPool.length === 0 ? `<option value="">Cadastre um profissional acima primeiro</option>` : staffPool.map((s) => `<option value="${s.id}">${escapeHtml(s.name)} (${escapeHtml(ROLE_LABELS[s.role] || s.role)})${s.conflictingEvents?.length ? ` — [Conflito: ${escapeHtml(s.conflictingEvents[0].eventTitle)}]` : ''}</option>`).join('')}
          </select>
          <button type="button" id="btn-assign-staff" class="min-h-[44px] bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-4 py-2 rounded-xl transition shrink-0">+ Escalar</button>
        </div>

        <div class="divide-y divide-stone-100">
          ${assignments.length === 0 ? `<p class="text-xs text-stone-400 text-center py-6">Nenhum profissional escalado ainda.</p>` : ''}
          ${assignments
            .map(
              (a) => `
            <div class="py-3 flex flex-wrap items-center justify-between gap-2">
              <div class="min-w-0">
                <p class="text-xs font-bold text-stone-900">${escapeHtml(a.staffName)}</p>
                <p class="text-[11px] text-stone-500">${escapeHtml(ROLE_LABELS[a.assignedRole] || a.assignedRole)} • ${escapeHtml(a.staffPhone)}</p>
              </div>
              <div class="flex items-center gap-1.5">
                <span class="text-[11px] font-bold px-2.5 py-1 rounded-full border ${a.confirmationStatus === 'CONFIRMADO' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : a.confirmationStatus === 'RECUSADO' ? 'bg-rose-50 text-rose-800 border-rose-200' : 'bg-amber-50 text-amber-800 border-amber-200'}">${ASSIGNMENT_STATUS_LABELS[a.confirmationStatus] || a.confirmationStatus}</span>
                <button type="button" data-copy-invite="${a.inviteToken}" data-staff-name="${escapeHtml(a.staffName)}" class="min-h-[40px] inline-flex items-center gap-1.5 text-xs bg-stone-100 hover:bg-stone-200 text-stone-800 px-3 py-1 rounded-xl font-semibold transition">${ICONS.link} <span>Copiar Link</span></button>
                <button type="button" data-remove-assign="${a.id}" data-status="${a.confirmationStatus}" data-staff-name="${escapeHtml(a.staffName)}" aria-label="Remover ${escapeHtml(a.staffName)} da escala" class="min-w-[40px] min-h-[40px] flex items-center justify-center text-base text-rose-600 hover:bg-rose-50 px-2 py-1 rounded-xl font-bold transition">&times;</button>
              </div>
            </div>`
            )
            .join('')}
        </div>
      </article>
    `;

    container.querySelectorAll('.slot-btn').forEach((btn) => {
      btn.addEventListener('click', () =>
        withLoading(
          btn,
          async () => {
            const key = btn.dataset.slotKey;
            const delta = Number(btn.dataset.delta);
            const nextVal = Math.max(0, ev[key] + delta);
            if (nextVal === ev[key]) return;
            try {
              await apiFetch(`/events/${ev.id}`, { method: 'PATCH', body: JSON.stringify({ [key]: nextVal }) });
              ev[key] = nextVal;
              const valEl = container.querySelector(`[data-slot-val="${key}"]`);
              if (valEl) valEl.textContent = String(nextVal);
              const nextTotalSlots = ev.slotsWaiter + ev.slotsKitchen + ev.slotsBar;
              const badgeEl = document.getElementById('escala-confirmed-badge');
              if (badgeEl) {
                badgeEl.textContent = `${confirmed}/${nextTotalSlots} confirmados`;
                badgeEl.className = `text-xs font-bold px-3 py-1 rounded-full shrink-0 ${confirmed >= nextTotalSlots && nextTotalSlots > 0 ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}`;
              }
            } catch (err) {
              showToast(err.message);
            }
          },
          '...'
        )
      );
    });

    const newStaffForm = document.getElementById('new-staff-form');
    newStaffForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('staff-name').value.trim();
      const role = document.getElementById('staff-role').value;
      const phone = document.getElementById('staff-phone').value.trim();

      if (name.length < 2) {
        return showToast('Informe o nome completo do profissional.');
      }
      if (phone.length < 8) {
        return showToast('Informe o WhatsApp com DDD (mín. 8 dígitos).');
      }

      const btn = newStaffForm.querySelector('button[type="submit"]');
      await withLoading(btn, async () => {
        try {
          await apiFetch('/staff', {
            method: 'POST',
            body: JSON.stringify({ name, role, phone })
          });
          showToast('Profissional cadastrado!');
          await loadAndRenderEscala();
        } catch (err) {
          showToast(err.message);
        }
      });
    });

    const btnAssignStaff = document.getElementById('btn-assign-staff');
    btnAssignStaff.addEventListener('click', () =>
      withLoading(btnAssignStaff, async () => {
        const staffMemberId = document.getElementById('assign-staff-select').value;
        if (!staffMemberId) return showToast('Cadastre um profissional primeiro.');
        try {
          const res = await apiFetch(`/events/${ev.id}/assignments`, {
            method: 'POST',
            body: JSON.stringify({ staffMemberId })
          });
          if (res.dateConflicts?.length) {
            showToast(`Atenção: escalado, mas já possui evento nesta data (${res.dateConflicts[0].eventTitle}).`);
          } else {
            showToast('Profissional escalado!');
          }
          await loadAndRenderEscala();
        } catch (err) {
          showToast(err.message);
        }
      })
    );

    container.querySelectorAll('[data-copy-invite]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const link = `${window.location.origin}${window.location.pathname.replace('app.html', 'confirmar.html')}?token=${btn.dataset.copyInvite}`;
        const msg = `Oi ${btn.dataset.staffName}! Você foi escalado para o evento *${ev.title}* em ${formatDateBR(ev.eventDate)} (${ev.location}). Confirme sua presença aqui: ${link}`;
        copyText(msg, `Link de ${btn.dataset.staffName} copiado!`);
      });
    });

    container.querySelectorAll('[data-remove-assign]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.status === 'CONFIRMADO' && !window.confirm(`${btn.dataset.staffName} já confirmou presença. Deseja realmente removê-lo da escala?`)) {
          return;
        }
        return withLoading(
          btn,
          async () => {
            try {
              await apiFetch(`/events/${ev.id}/assignments/${btn.dataset.removeAssign}`, { method: 'DELETE' });
              showToast('Removido da escala.');
              await loadAndRenderEscala();
            } catch (err) {
              showToast(err.message);
            }
          },
          '...'
        );
      });
    });
  } catch (err) {
    renderErrorCard(container, err.message || 'Erro ao carregar a escala.', loadAndRenderEscala);
  }
}

// ==================== INIT & LISTENERS ====================
const user = getStoredUser();
if (user) {
  document.getElementById('header-buffet-name').textContent = user.buffetName;
}

document.getElementById('btn-logout').addEventListener('click', () => {
  clearSession();
  window.location.href = 'index.html';
});

document.querySelectorAll('[data-nav]').forEach((btn) => {
  btn.addEventListener('click', () => navigate(btn.dataset.nav));
});

document.getElementById('btn-new-quote').addEventListener('click', () => navigate('orcamento'));
document.getElementById('pipeline-search').addEventListener('input', renderPipeline);

const calcDateEl = document.getElementById('calc-date');
calcDateEl.min = getTodayISO();

const calcGuestsRange = document.getElementById('calc-guests');
const calcGuestsInput = document.getElementById('calc-guests-input');

calcGuestsRange.addEventListener('input', () => {
  calcGuestsInput.value = calcGuestsRange.value;
  updateCalculatorUI();
});

calcGuestsInput.addEventListener('input', () => {
  const num = Number(calcGuestsInput.value);
  if (Number.isFinite(num) && num >= 20 && num <= 400) {
    calcGuestsRange.value = String(num);
  }
  updateCalculatorUI();
});

['calc-date', 'calc-signal-pct'].forEach((id) => {
  document.getElementById(id).addEventListener('input', updateCalculatorUI);
});
document.querySelectorAll('.calc-extra').forEach((el) => {
  el.addEventListener('change', updateCalculatorUI);
});

const packagesModal = document.getElementById('packages-modal');
function closePackagesModal() {
  packagesModal.classList.add('hidden');
}

document.getElementById('btn-manage-packages').addEventListener('click', () => {
  renderPackagesModal();
  packagesModal.classList.remove('hidden');
});

document.getElementById('btn-close-packages').addEventListener('click', closePackagesModal);
packagesModal.addEventListener('click', (e) => {
  if (e.target === packagesModal) closePackagesModal();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !packagesModal.classList.contains('hidden')) closePackagesModal();
});

const newPkgForm = document.getElementById('new-package-form');
newPkgForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('pkg-name').value.trim();
  const pricePerGuest = parseBRLInput(document.getElementById('pkg-price').value);
  const description = document.getElementById('pkg-desc').value.trim();

  if (name.length < 2) {
    return showToast('Informe o nome do pacote.');
  }
  if (!Number.isFinite(pricePerGuest) || pricePerGuest < 0) {
    return showToast('Informe um valor válido por pessoa.');
  }

  const btn = newPkgForm.querySelector('button[type="submit"]');
  await withLoading(btn, async () => {
    try {
      await apiFetch('/packages', {
        method: 'POST',
        body: JSON.stringify({ name, pricePerGuest, description })
      });
      newPkgForm.reset();
      showToast('Pacote adicionado!');
      await loadAndRenderCalculator();
      renderPackagesModal();
    } catch (err) {
      showToast(err.message);
    }
  });
});

document.getElementById('btn-copy-wa').addEventListener('click', () => {
  const d = getCalcData();
  const msg = `*PROPOSTA COMERCIAL — ${user?.buffetName || 'BuffetMax'}*\n\nOlá *${d.clientName || 'Cliente'}*! Segue o orçamento para ${d.type}:\n• Data: ${formatDateBR(d.eventDate)}\n• Local: ${d.location || 'A definir'}\n• Convidados: ${d.guestsCount} pessoas\n• Pacote: ${d.packageName}\n\n*Valor Total:* ${formatBRL(d.totalValue)}\n*Sinal (${Math.round(d.depositPct * 100)}%):* ${formatBRL(d.signalVal)}\n*Saldo Restante:* ${formatBRL(d.balanceVal)}`;
  copyText(msg, 'Proposta copiada para o WhatsApp!');
});

function resetCalculatorForm() {
  document.getElementById('calc-client').value = '';
  document.getElementById('calc-phone').value = '';
  document.getElementById('calc-date').value = '';
  document.getElementById('calc-location').value = '';
  calcGuestsRange.value = '100';
  calcGuestsInput.value = '100';
  document.querySelectorAll('.calc-extra').forEach((chk) => {
    chk.checked = false;
  });
  document.getElementById('calc-date-warning').classList.add('hidden');
  updateCalculatorUI();
}

const btnSaveQuote = document.getElementById('btn-save-quote');
btnSaveQuote.addEventListener('click', () => {
  const d = getCalcData();
  if (!d.clientName || !d.eventDate || !d.location) {
    return showToast('Preencha Cliente, Data e Local.');
  }
  if (d.guestsCount < 1) {
    return showToast('Informe pelo menos 1 convidado.');
  }
  if (packagesCache.length === 0 && d.totalValue <= 0) {
    return showToast('Cadastre ao menos um pacote antes de salvar.');
  }
  if (d.eventDate < getTodayISO() && !window.confirm('A data escolhida já passou. Deseja salvar este orçamento mesmo assim?')) {
    return;
  }
  return withLoading(btnSaveQuote, async () => {
    try {
      const res = await apiFetch('/events', {
        method: 'POST',
        body: JSON.stringify({
          title: `${d.type} ${d.clientName}`,
          clientName: d.clientName,
          clientPhone: d.clientPhone,
          eventDate: d.eventDate,
          location: d.location,
          guestsCount: d.guestsCount,
          menuSummary: `Pacote ${d.packageName}. ${d.extras.map((e) => e.label).join(', ')}`,
          totalValue: d.totalValue,
          depositPaid: 0,
          slotsWaiter: Math.max(2, Math.ceil(d.guestsCount / 30)),
          slotsKitchen: 2,
          slotsBar: 1,
          quote: {
            packageName: d.packageName,
            pricePerGuest: d.pricePerGuest,
            extras: d.extras,
            extrasTotal: d.extrasTotal,
            depositPercentage: d.depositPct,
            calculatedTotal: d.totalValue
          }
        })
      });
      selectedEventId = res.event.id;
      resetCalculatorForm();
      showToast('Orçamento salvo no Pipeline!');
      await navigate('pipeline');
    } catch (err) {
      showToast(err.message);
    }
  });
});

document.getElementById('ficha-event-select').addEventListener('change', (e) => {
  selectedEventId = e.target.value;
  persistNavState('ficha', selectedEventId);
  loadAndRenderFicha();
});

document.getElementById('escala-event-select').addEventListener('change', (e) => {
  selectedEventId = e.target.value;
  persistNavState('escala', selectedEventId);
  loadAndRenderEscala();
});

const initialNav = restoreNavState();
if (initialNav.eventId) selectedEventId = initialNav.eventId;
navigate(initialNav.screen);

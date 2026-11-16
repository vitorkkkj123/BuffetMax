import { apiFetch, clearSession, escapeHtml, formatBRL, formatDateBR, getStoredUser, withLoading } from './api.js';

const STATUS_CONFIG = {
  ORÇADO: { label: 'Orçado', badge: 'bg-stone-100 text-stone-700 border-stone-300' },
  SINAL_PAGO: { label: 'Sinal Pago', badge: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  SEMANA_EVENTO: { label: 'Semana do Evento', badge: 'bg-amber-50 text-amber-800 border-amber-200' },
  CONCLUIDO: { label: 'Concluído', badge: 'bg-stone-900 text-white border-stone-900' }
};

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

function copyText(text, msg) {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(msg)).catch(() => showToast(msg));
  } else {
    showToast(msg);
  }
}

function renderErrorCard(container, message, onRetry) {
  container.innerHTML = `
    <div role="alert" class="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-center space-y-3">
      <p class="text-sm font-bold text-rose-800">⚠️ ${escapeHtml(message)}</p>
      <button type="button" class="retry-btn min-h-[44px] px-4 py-2 bg-white border border-rose-200 hover:bg-rose-100/50 text-rose-800 font-bold text-xs rounded-xl transition">
        Tentar novamente
      </button>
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
  if (eventId) selectedEventId = eventId;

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
                <span class="text-xs font-semibold text-stone-500">📅 ${formatDateBR(ev.eventDate)}</span>
              </div>
              <h3 class="font-display text-base sm:text-lg font-bold text-stone-900 mt-1.5 truncate">${escapeHtml(ev.title)}</h3>
              <p class="text-xs text-stone-500 mt-0.5">📍 ${escapeHtml(ev.location)} • 👥 ${ev.guestsCount} conv.</p>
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
            <span class="text-xs font-semibold ${confirmed < totalSlots ? 'text-amber-700' : 'text-emerald-700'}">
              👷 Equipe: ${confirmed}/${totalSlots}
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

function getCalcData() {
  const clientName = document.getElementById('calc-client').value.trim();
  const clientPhone = document.getElementById('calc-phone').value.trim();
  const eventDate = document.getElementById('calc-date').value;
  const type = document.getElementById('calc-type').value;
  const location = document.getElementById('calc-location').value.trim();
  const guestsCount = Number(document.getElementById('calc-guests').value || 100);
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
  const signalVal = totalValue * depositPct;
  const balanceVal = totalValue - signalVal;

  return { clientName, clientPhone, eventDate, type, location, guestsCount, packageName, pricePerGuest, extras, extrasTotal, depositPct, totalValue, signalVal, balanceVal };
}

async function updateCalculatorUI() {
  const d = getCalcData();
  document.getElementById('calc-guests-label').textContent = `${d.guestsCount} pessoas`;
  document.getElementById('calc-summary-guests').textContent = `${d.guestsCount} conv.`;
  document.getElementById('calc-total').textContent = formatBRL(d.totalValue);
  document.getElementById('calc-per-guest').textContent = `${formatBRL(d.totalValue / d.guestsCount)} por convidado`;
  document.getElementById('calc-signal-val').textContent = formatBRL(d.signalVal);
  document.getElementById('calc-balance-val').textContent = formatBRL(d.balanceVal);

  const warnEl = document.getElementById('calc-date-warning');
  if (d.eventDate) {
    try {
      const { hasConflict, conflicts } = await apiFetch(`/events/check-date?date=${d.eventDate}`);
      if (hasConflict) {
        warnEl.textContent = `⚠️ Já existe evento confirmado nesta data (${conflicts[0].title}).`;
        warnEl.classList.remove('hidden');
      } else {
        warnEl.classList.add('hidden');
      }
    } catch {
      warnEl.classList.add('hidden');
    }
  } else {
    warnEl.classList.add('hidden');
  }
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
    const balance = Math.max(0, ev.totalValue - ev.depositPaid);
    const pct = ev.totalValue > 0 ? Math.min(100, Math.round((ev.depositPaid / ev.totalValue) * 100)) : 0;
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
            <a href="${contractUrl}" target="_blank" rel="noopener noreferrer" class="min-h-[40px] inline-flex items-center justify-center bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-4 py-2 rounded-xl transition">📄 Abrir Contrato / PDF</a>
            <button type="button" id="btn-copy-contract" class="min-h-[40px] bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs px-4 py-2 rounded-xl transition">🔗 Copiar Link do Contrato</button>
          </div>
        ` : ''}
      </article>

      <article class="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(28,25,23,0.03)] space-y-4">
        <div class="flex items-center justify-between">
          <h4 class="font-display text-base font-bold text-stone-900">💰 Financeiro &amp; Extrato</h4>
          <span class="text-xs font-bold px-2.5 py-1 rounded-full bg-stone-100 text-stone-700">${pct}% quitado</span>
        </div>
        <div class="grid grid-cols-3 gap-2.5 text-center">
          <div class="bg-canvas p-3 rounded-xl border border-stone-200"><p class="text-[10px] font-semibold text-stone-500 uppercase">Total</p><p class="text-sm sm:text-base font-extrabold text-stone-900 mt-0.5">${formatBRL(ev.totalValue)}</p></div>
          <div class="bg-emerald-50 p-3 rounded-xl border border-emerald-200"><p class="text-[10px] font-semibold text-emerald-700 uppercase">Pago</p><p class="text-sm sm:text-base font-extrabold text-emerald-700 mt-0.5">${formatBRL(ev.depositPaid)}</p></div>
          <div class="bg-amber-50 p-3 rounded-xl border border-amber-200"><p class="text-[10px] font-semibold text-amber-800 uppercase">Saldo</p><p class="text-sm sm:text-base font-extrabold text-amber-800 mt-0.5">${formatBRL(balance)}</p></div>
        </div>
        ${balance > 0 ? `
          <div class="flex flex-wrap gap-2.5 no-print">
            ${ev.depositPaid === 0 ? `<button type="button" id="btn-pay-signal" class="flex-1 min-h-[44px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-2.5 px-4 rounded-xl transition">✅ Registrar Sinal (50%)</button>` : ''}
            <button type="button" id="btn-pay-full" class="flex-1 min-h-[44px] bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs py-2.5 px-4 rounded-xl transition">💳 Quitar Saldo Restante</button>
          </div>
          <form id="new-payment-form" class="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-stone-100 no-print">
            <input id="pay-amount" type="number" min="0.01" step="0.01" max="${balance}" required placeholder="Valor (R$)" class="min-h-[40px] border border-stone-300 rounded-xl px-3 py-1.5 text-xs" />
            <select id="pay-method" class="min-h-[40px] border border-stone-300 rounded-xl px-3 py-1.5 text-xs bg-white">
              <option value="PIX">PIX</option>
              <option value="CARTAO">Cartão</option>
              <option value="DINHEIRO">Dinheiro</option>
              <option value="TRANSFERENCIA">Transferência</option>
            </select>
            <input id="pay-note" placeholder="Obs. (ex: 1ª parcela)" class="min-h-[40px] border border-stone-300 rounded-xl px-3 py-1.5 text-xs" />
            <button type="submit" class="min-h-[40px] bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl transition">+ Lançar Pagamento</button>
          </form>
        ` : ''}
        ${payments.length > 0 ? `
          <div class="border-t border-stone-100 pt-3 space-y-1.5 text-xs">
            <p class="font-bold text-stone-700">Lançamentos registrados</p>
            <div class="divide-y divide-stone-100">
              ${payments.map((p) => `
                <div class="py-2 flex items-center justify-between gap-2">
                  <span>${formatDateBR(p.paidAt)} • <strong>${escapeHtml(p.method)}</strong>${p.note ? ` — ${escapeHtml(p.note)}` : ''}</span>
                  <div class="flex items-center gap-2">
                    <strong class="text-emerald-700">${formatBRL(p.amount)}</strong>
                    <button type="button" data-del-payment="${p.id}" class="text-rose-600 font-bold px-1.5 py-0.5 rounded hover:bg-rose-50 no-print" aria-label="Remover pagamento">&times;</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </article>

      <article class="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(28,25,23,0.03)] space-y-3">
        <h4 class="font-display text-base font-bold text-stone-900">🍽️ Cardápio &amp; Observações</h4>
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

    document.getElementById('ficha-status-select').addEventListener('change', async (e) => {
      try {
        await apiFetch(`/events/${ev.id}`, { method: 'PATCH', body: JSON.stringify({ status: e.target.value }) });
        showToast('Status atualizado!');
        const res = await apiFetch('/events');
        eventsCache = res.events;
      } catch (err) {
        showToast(err.message);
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
            body: JSON.stringify({ amount: Math.round(ev.totalValue * 0.5), method: 'PIX', note: 'Sinal de reserva (50%)' })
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
      const btn = newPayForm.querySelector('button[type="submit"]');
      await withLoading(btn, async () => {
        try {
          await apiFetch(`/events/${ev.id}/payments`, {
            method: 'POST',
            body: JSON.stringify({
              amount: document.getElementById('pay-amount').value,
              method: document.getElementById('pay-method').value,
              note: document.getElementById('pay-note').value
            })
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
      btn.addEventListener('click', () =>
        withLoading(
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
        )
      );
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
            <p class="text-xs text-stone-500 mt-0.5">📅 ${formatDateBR(ev.eventDate)} • Chegada: ${escapeHtml(ev.setupTime || '-')}</p>
          </div>
          <span class="text-xs font-bold px-3 py-1 rounded-full shrink-0 ${confirmed >= totalSlots && totalSlots > 0 ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}">${confirmed}/${totalSlots} confirmados</span>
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
                <span class="text-base font-extrabold text-stone-900 min-w-[20px]">${s.val}</span>
                <button type="button" data-slot-key="${s.key}" data-delta="1" aria-label="Aumentar vagas de ${s.label}" class="slot-btn w-9 h-9 bg-white border border-stone-300 hover:bg-stone-100 rounded-lg text-sm font-bold transition">+</button>
              </div>
            </div>`
            )
            .join('')}
        </div>
      </article>

      <article class="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(28,25,23,0.03)] space-y-3.5">
        <h4 class="text-xs font-bold uppercase tracking-wider text-stone-500">Cadastrar Novo Profissional no Pool</h4>
        <form id="new-staff-form" class="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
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
            <input id="staff-phone" required placeholder="WhatsApp" class="w-full min-h-[44px] border border-stone-300 rounded-xl px-3 py-2 text-base sm:text-xs text-stone-900 focus:border-amber-600 focus:outline-none" />
          </div>
          <button type="submit" class="min-h-[44px] bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs py-2 rounded-xl transition">+ Cadastrar</button>
        </form>
      </article>

      <article class="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(28,25,23,0.03)] space-y-3.5">
        <h4 class="text-xs font-bold uppercase tracking-wider text-stone-500">Escalar para este Evento</h4>
        <div class="flex gap-2">
          <label for="assign-staff-select" class="sr-only">Selecionar profissional</label>
          <select id="assign-staff-select" class="flex-1 min-h-[44px] border border-stone-300 rounded-xl px-3 py-2 text-base sm:text-xs bg-white text-stone-900 focus:border-amber-600 focus:outline-none">
            ${staffPool.length === 0 ? `<option value="">Cadastre um profissional acima primeiro</option>` : staffPool.map((s) => `<option value="${s.id}">${escapeHtml(s.name)} (${escapeHtml(s.role)})${s.conflictingEvents?.length ? ` — ⚠️ Já escalado em ${escapeHtml(s.conflictingEvents[0].eventTitle)}` : ''}</option>`).join('')}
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
                <p class="text-[11px] text-stone-500">${escapeHtml(a.assignedRole)} • ${escapeHtml(a.staffPhone)}</p>
              </div>
              <div class="flex items-center gap-1.5">
                <span class="text-[11px] font-bold px-2.5 py-1 rounded-full border ${a.confirmationStatus === 'CONFIRMADO' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : a.confirmationStatus === 'RECUSADO' ? 'bg-rose-50 text-rose-800 border-rose-200' : 'bg-amber-50 text-amber-800 border-amber-200'}">${a.confirmationStatus}</span>
                <button type="button" data-copy-invite="${a.inviteToken}" data-staff-name="${escapeHtml(a.staffName)}" class="min-h-[36px] text-xs bg-stone-100 hover:bg-stone-200 text-stone-800 px-3 py-1 rounded-xl font-semibold transition">🔗 Link</button>
                <button type="button" data-remove-assign="${a.id}" aria-label="Remover ${escapeHtml(a.staffName)} da escala" class="min-w-[36px] min-h-[36px] text-sm text-rose-600 hover:bg-rose-50 px-2 py-1 rounded-xl font-bold transition">&times;</button>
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
            await apiFetch(`/events/${ev.id}`, { method: 'PATCH', body: JSON.stringify({ [key]: nextVal }) });
            await loadAndRenderEscala();
          },
          '...'
        )
      );
    });

    const newStaffForm = document.getElementById('new-staff-form');
    newStaffForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = newStaffForm.querySelector('button[type="submit"]');
      await withLoading(btn, async () => {
        try {
          await apiFetch('/staff', {
            method: 'POST',
            body: JSON.stringify({
              name: document.getElementById('staff-name').value,
              role: document.getElementById('staff-role').value,
              phone: document.getElementById('staff-phone').value
            })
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
            showToast(`⚠️ Escalado, mas já possui evento nesta data (${res.dateConflicts[0].eventTitle})!`);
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
      btn.addEventListener('click', () =>
        withLoading(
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
        )
      );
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

['calc-guests', 'calc-date', 'calc-signal-pct'].forEach((id) => {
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
  const btn = newPkgForm.querySelector('button[type="submit"]');
  await withLoading(btn, async () => {
    try {
      await apiFetch('/packages', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('pkg-name').value,
          pricePerGuest: document.getElementById('pkg-price').value,
          description: document.getElementById('pkg-desc').value
        })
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
  const msg = `*PROPOSTA - ${user?.buffetName || 'BuffetMax'}*\n\nOlá *${d.clientName || 'Cliente'}*! Segue orçamento para ${d.type}:\n📅 Data: ${formatDateBR(d.eventDate)}\n📍 Local: ${d.location || 'A definir'}\n👥 Convidados: ${d.guestsCount}\n🍴 Pacote: ${d.packageName}\n\n💰 *Total:* ${formatBRL(d.totalValue)}\n🔒 *Sinal (${Math.round(d.depositPct * 100)}%):* ${formatBRL(d.signalVal)}\n📌 *Saldo:* ${formatBRL(d.balanceVal)}`;
  copyText(msg, 'Proposta copiada para o WhatsApp!');
});

const btnSaveQuote = document.getElementById('btn-save-quote');
btnSaveQuote.addEventListener('click', () => {
  const d = getCalcData();
  if (!d.clientName || !d.eventDate || !d.location) {
    return showToast('Preencha Cliente, Data e Local.');
  }
  if (packagesCache.length === 0 && d.totalValue <= 0) {
    return showToast('Cadastre ao menos um pacote antes de salvar.');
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
      showToast('Orçamento salvo no Pipeline!');
      await navigate('pipeline');
    } catch (err) {
      showToast(err.message);
    }
  });
});

document.getElementById('ficha-event-select').addEventListener('change', (e) => {
  selectedEventId = e.target.value;
  loadAndRenderFicha();
});

document.getElementById('escala-event-select').addEventListener('change', (e) => {
  selectedEventId = e.target.value;
  loadAndRenderEscala();
});

navigate('pipeline');

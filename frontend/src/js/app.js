import { apiFetch, clearSession, formatBRL, formatDateBR, getStoredUser, withLoading } from './api.js';

const STATUS_CONFIG = {
  ORÇADO: { label: 'Orçado', badge: 'bg-slate-100 text-slate-700 border-slate-300' },
  SINAL_PAGO: { label: 'Sinal Pago', badge: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  SEMANA_EVENTO: { label: 'Semana do Evento', badge: 'bg-amber-100 text-amber-800 border-amber-300' },
  CONCLUIDO: { label: 'Concluído', badge: 'bg-blue-100 text-blue-800 border-blue-300' }
};

let eventsCache = [];
let staffPool = [];
let packagesCache = [];
let selectedPackageId = null;
let currentFilter = 'ALL';
let selectedEventId = null;

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.remove('opacity-0');
  toast.classList.add('opacity-100');
  setTimeout(() => {
    toast.classList.remove('opacity-100');
    toast.classList.add('opacity-0');
  }, 2500);
}

function copyText(text, msg) {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(msg)).catch(() => showToast(msg));
  } else {
    showToast(msg);
  }
}

async function navigate(screen, eventId = null) {
  if (eventId) selectedEventId = eventId;

  document.querySelectorAll('.screen').forEach((el) => el.classList.add('hidden'));
  document.getElementById(`screen-${screen}`).classList.remove('hidden');

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    const active = btn.dataset.nav === screen;
    btn.className = active
      ? 'nav-btn px-3 py-1.5 rounded-md transition bg-amber-500 text-slate-950 font-bold'
      : 'nav-btn px-3 py-1.5 rounded-md transition text-slate-300 hover:text-white';
  });

  document.querySelectorAll('.mob-nav-btn').forEach((btn) => {
    const active = btn.dataset.nav === screen;
    btn.className = active
      ? 'mob-nav-btn flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold text-amber-600 bg-amber-50/60 border-t-2 border-amber-500'
      : 'mob-nav-btn flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-500';
  });

  if (screen === 'pipeline') await loadAndRenderPipeline();
  if (screen === 'orcamento') await loadAndRenderCalculator();
  if (screen === 'ficha') await loadAndRenderFicha();
  if (screen === 'escala') await loadAndRenderEscala();
}

// ==================== PIPELINE ====================
async function loadAndRenderPipeline() {
  try {
    const { events } = await apiFetch('/events');
    eventsCache = events;
    if (!selectedEventId && events.length > 0) selectedEventId = events[0].id;
    renderPipeline();
  } catch (err) {
    showToast(err.message);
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
    <div class="bg-white border border-slate-200 rounded-xl p-2.5 shadow-sm">
      <p class="text-[10px] font-semibold text-slate-500 uppercase">Ativos</p>
      <p class="text-base font-black text-slate-900">${activeEvents.length} eventos</p>
    </div>
    <div class="bg-white border border-slate-200 rounded-xl p-2.5 shadow-sm">
      <p class="text-[10px] font-semibold text-slate-500 uppercase">Saldo a Receber</p>
      <p class="text-base font-black text-amber-600">${formatBRL(balanceToReceive)}</p>
    </div>
    <div class="bg-white border border-slate-200 rounded-xl p-2.5 shadow-sm">
      <p class="text-[10px] font-semibold text-slate-500 uppercase">Vagas Abertas</p>
      <p class="text-base font-black text-rose-600">${openSlots} vagas</p>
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
      (f) => `<button data-filter="${f.key}" class="filter-pill px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border ${currentFilter === f.key ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'}">${f.label}</button>`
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
    listEl.innerHTML = `<div class="bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center text-xs text-slate-500">Nenhum evento encontrado. Clique em "+ Novo Orçamento" para começar.</div>`;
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
        <div class="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-[11px] font-bold px-2 py-0.5 rounded-full border ${st.badge}">${st.label}</span>
                <span class="text-xs font-semibold text-slate-500">📅 ${formatDateBR(ev.eventDate)}</span>
              </div>
              <h3 class="text-sm sm:text-base font-bold text-slate-900 mt-1">${ev.title}</h3>
              <p class="text-xs text-slate-500">📍 ${ev.location} • 👥 ${ev.guestsCount} conv.</p>
            </div>
            <div class="text-right">
              <p class="text-xs text-slate-400">Total</p>
              <p class="text-sm font-black text-slate-900">${formatBRL(ev.totalValue)}</p>
            </div>
          </div>

          <div class="bg-slate-50 rounded-xl p-2.5 space-y-1.5">
            <div class="flex justify-between text-[11px]">
              <span class="text-emerald-700 font-semibold">Pago: ${formatBRL(ev.depositPaid)} (${pct}%)</span>
              <span class="text-slate-600 font-semibold">Saldo: ${formatBRL(balance)}</span>
            </div>
            <div class="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
              <div class="h-full bg-emerald-500 rounded-full" style="width:${pct}%"></div>
            </div>
          </div>

          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-semibold ${confirmed < totalSlots ? 'text-amber-700' : 'text-emerald-700'}">👷 Equipe: ${confirmed}/${totalSlots}</span>
            <div class="flex gap-1.5">
              <button data-go-escala="${ev.id}" class="px-2.5 py-1.5 text-xs font-semibold bg-slate-100 rounded-lg">Escala</button>
              <button data-go-ficha="${ev.id}" class="px-3 py-1.5 text-xs font-bold bg-slate-900 text-white rounded-lg">Abrir Ficha →</button>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  listEl.querySelectorAll('[data-go-escala]').forEach((b) => b.addEventListener('click', () => navigate('escala', b.dataset.goEscala)));
  listEl.querySelectorAll('[data-go-ficha]').forEach((b) => b.addEventListener('click', () => navigate('ficha', b.dataset.goFicha)));
}

// ==================== CALCULADORA & PACOTES ====================
async function loadAndRenderCalculator() {
  try {
    const { packages } = await apiFetch('/packages');
    packagesCache = packages;
    if (!selectedPackageId || !packagesCache.some((p) => p.id === selectedPackageId)) {
      selectedPackageId = packagesCache[0]?.id || null;
    }
    renderPackagesList();
    updateCalculatorUI();
  } catch (err) {
    showToast(err.message);
  }
}

function renderPackagesList() {
  const listEl = document.getElementById('calc-packages-list');
  if (packagesCache.length === 0) {
    listEl.innerHTML = `<p class="text-xs text-rose-600">Nenhum pacote cadastrado. Clique em "Gerenciar Pacotes" para criar um.</p>`;
    return;
  }

  listEl.innerHTML = packagesCache
    .map((p) => {
      const checked = p.id === selectedPackageId;
      return `
        <label class="flex items-center justify-between p-2.5 border rounded-xl cursor-pointer ${checked ? 'border-amber-400 bg-amber-50/40' : 'border-slate-200'}">
          <div class="flex items-center gap-2.5">
            <input type="radio" name="calc-pkg" value="${p.pricePerGuest}" data-id="${p.id}" data-name="${p.name}" ${checked ? 'checked' : ''} class="accent-amber-500" />
            <div>
              <p class="text-xs font-bold text-slate-800">${p.name}</p>
              ${p.description ? `<p class="text-[11px] text-slate-500">${p.description}</p>` : ''}
            </div>
          </div>
          <span class="text-xs font-bold text-slate-700 whitespace-nowrap">${formatBRL(p.pricePerGuest)}/p</span>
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
    modalList.innerHTML = `<p class="py-4 text-center text-slate-400">Nenhum pacote cadastrado.</p>`;
    return;
  }
  modalList.innerHTML = packagesCache
    .map(
      (p) => `
      <div class="py-2.5 flex items-center justify-between gap-2">
        <div>
          <p class="font-bold text-slate-900">${p.name} — ${formatBRL(p.pricePerGuest)}/p</p>
          ${p.description ? `<p class="text-[11px] text-slate-500">${p.description}</p>` : ''}
        </div>
        <button data-del-pkg="${p.id}" class="text-xs text-rose-600 font-bold px-2 py-1 rounded-lg hover:bg-rose-50">&times;</button>
      </div>`
    )
    .join('');

  modalList.querySelectorAll('[data-del-pkg]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiFetch(`/packages/${btn.dataset.delPkg}`, { method: 'DELETE' });
      showToast('Pacote removido!');
      await loadAndRenderCalculator();
      renderPackagesModal();
    });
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
  }
}

// ==================== FICHA TÉCNICA ====================
function populateSelect(selectId) {
  const sel = document.getElementById(selectId);
  sel.innerHTML = eventsCache.map((e) => `<option value="${e.id}" ${e.id === selectedEventId ? 'selected' : ''}>${formatDateBR(e.eventDate)} — ${e.title}</option>`).join('');
}

async function loadAndRenderFicha() {
  if (eventsCache.length === 0) {
    const res = await apiFetch('/events');
    eventsCache = res.events;
  }
  if (!selectedEventId && eventsCache.length > 0) selectedEventId = eventsCache[0].id;
  populateSelect('ficha-event-select');

  const container = document.getElementById('ficha-content');
  if (!selectedEventId) {
    container.innerHTML = `<div class="bg-white rounded-2xl p-6 text-center text-xs text-slate-500">Crie um orçamento primeiro para visualizar a ficha técnica.</div>`;
    return;
  }

  const { event: ev, quotes } = await apiFetch(`/events/${selectedEventId}`);
  const balance = Math.max(0, ev.totalValue - ev.depositPaid);
  const pct = ev.totalValue > 0 ? Math.min(100, Math.round((ev.depositPaid / ev.totalValue) * 100)) : 0;

  container.innerHTML = `
    <div class="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-base font-bold">${ev.title}</h3>
          <p class="text-xs text-slate-500">Cliente: ${ev.clientName} • ${ev.clientPhone || '-'}</p>
        </div>
        <select id="ficha-status-select" class="text-xs font-bold border border-slate-300 rounded-xl px-3 py-1.5 bg-slate-50">
          ${Object.entries(STATUS_CONFIG).map(([k, v]) => `<option value="${k}" ${ev.status === k ? 'selected' : ''}>Status: ${v.label}</option>`).join('')}
        </select>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div class="bg-slate-50 p-2.5 rounded-xl"><p class="text-[10px] text-slate-400">DATA</p><p class="font-bold">${formatDateBR(ev.eventDate)}</p></div>
        <div class="bg-slate-50 p-2.5 rounded-xl"><p class="text-[10px] text-slate-400">MONTAGEM / INÍCIO</p><p class="font-bold">${ev.setupTime || '-'} / ${ev.startTime || '-'}</p></div>
        <div class="bg-slate-50 p-2.5 rounded-xl"><p class="text-[10px] text-slate-400">CONVIDADOS</p><p class="font-bold">${ev.guestsCount} pessoas</p></div>
        <div class="bg-slate-50 p-2.5 rounded-xl"><p class="text-[10px] text-slate-400">LOCAL</p><p class="font-bold truncate">${ev.location}</p></div>
      </div>
    </div>

    <div class="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
      <div class="flex items-center justify-between"><h4 class="text-sm font-bold">💰 Financeiro</h4><span class="text-xs font-bold">${pct}% quitado</span></div>
      <div class="grid grid-cols-3 gap-2 text-center">
        <div class="bg-slate-50 p-2.5 rounded-xl border border-slate-200"><p class="text-[10px] text-slate-500">Total</p><p class="text-sm font-black">${formatBRL(ev.totalValue)}</p></div>
        <div class="bg-emerald-50 p-2.5 rounded-xl border border-emerald-200"><p class="text-[10px] text-emerald-700">Pago</p><p class="text-sm font-black text-emerald-700">${formatBRL(ev.depositPaid)}</p></div>
        <div class="bg-amber-50 p-2.5 rounded-xl border border-amber-200"><p class="text-[10px] text-amber-800">Saldo</p><p class="text-sm font-black text-amber-700">${formatBRL(balance)}</p></div>
      </div>
      ${balance > 0 ? `
        <div class="flex flex-wrap gap-2">
          ${ev.depositPaid === 0 ? `<button id="btn-pay-signal" class="flex-1 bg-emerald-500 text-slate-950 font-bold text-xs py-2.5 px-3 rounded-xl">✅ Registrar Sinal (50%)</button>` : ''}
          <button id="btn-pay-full" class="flex-1 bg-slate-900 text-white font-bold text-xs py-2.5 px-3 rounded-xl">💳 Quitar Saldo Total</button>
        </div>
      ` : ''}
    </div>

    <div class="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
      <h4 class="text-sm font-bold">🍽️ Cardápio &amp; Observações</h4>
      <p class="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl">${ev.menuSummary || (quotes[0] ? `Pacote: ${quotes[0].packageName}` : 'Sem resumo de cardápio.')}</p>
      <textarea id="ficha-notes" rows="3" class="w-full border border-slate-300 rounded-xl p-2.5 text-xs" placeholder="Restrições alimentares, instruções de acesso...">${ev.operationalNotes || ''}</textarea>
      <div class="flex justify-end">
        <button id="btn-save-notes" class="bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-xl">Salvar Observações</button>
      </div>
    </div>
  `;

  document.getElementById('ficha-status-select').addEventListener('change', async (e) => {
    await apiFetch(`/events/${ev.id}`, { method: 'PATCH', body: JSON.stringify({ status: e.target.value }) });
    showToast('Status atualizado!');
    await loadAndRenderPipeline();
  });

  const btnPaySignal = document.getElementById('btn-pay-signal');
  btnPaySignal?.addEventListener('click', () =>
    withLoading(btnPaySignal, async () => {
      await apiFetch(`/events/${ev.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ depositPaid: Math.round(ev.totalValue * 0.5), status: 'SINAL_PAGO' })
      });
      showToast('Sinal registrado!');
      await loadAndRenderFicha();
    })
  );

  const btnPayFull = document.getElementById('btn-pay-full');
  btnPayFull?.addEventListener('click', () =>
    withLoading(btnPayFull, async () => {
      await apiFetch(`/events/${ev.id}`, { method: 'PATCH', body: JSON.stringify({ depositPaid: ev.totalValue }) });
      showToast('Saldo quitado!');
      await loadAndRenderFicha();
    })
  );

  const btnSaveNotes = document.getElementById('btn-save-notes');
  btnSaveNotes.addEventListener('click', () =>
    withLoading(btnSaveNotes, async () => {
      const operationalNotes = document.getElementById('ficha-notes').value;
      await apiFetch(`/events/${ev.id}`, { method: 'PATCH', body: JSON.stringify({ operationalNotes }) });
      showToast('Observações salvas!');
    })
  );
}

// ==================== ESCALA ====================
async function loadAndRenderEscala() {
  if (eventsCache.length === 0) {
    const res = await apiFetch('/events');
    eventsCache = res.events;
  }
  const staffRes = await apiFetch('/staff');
  staffPool = staffRes.staff;

  if (!selectedEventId && eventsCache.length > 0) selectedEventId = eventsCache[0].id;
  populateSelect('escala-event-select');

  const container = document.getElementById('escala-content');
  if (!selectedEventId) {
    container.innerHTML = `<div class="bg-white rounded-2xl p-6 text-center text-xs text-slate-500">Crie um evento primeiro para gerenciar a escala.</div>`;
    return;
  }

  const { event: ev, assignments } = await apiFetch(`/events/${selectedEventId}`);
  const totalSlots = ev.slotsWaiter + ev.slotsKitchen + ev.slotsBar;
  const confirmed = assignments.filter((a) => a.confirmationStatus === 'CONFIRMADO').length;

  container.innerHTML = `
    <div class="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-sm font-bold">${ev.title}</h3>
          <p class="text-xs text-slate-500">📅 ${formatDateBR(ev.eventDate)} • Chegada: ${ev.setupTime || '-'}</p>
        </div>
        <span class="text-xs font-black px-2.5 py-1 rounded-full ${confirmed >= totalSlots && totalSlots > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">${confirmed}/${totalSlots} confirmados</span>
      </div>

      <div class="grid grid-cols-3 gap-2 text-center">
        ${[
          { key: 'slotsWaiter', label: 'Garçom', val: ev.slotsWaiter },
          { key: 'slotsKitchen', label: 'Cozinha', val: ev.slotsKitchen },
          { key: 'slotsBar', label: 'Barman', val: ev.slotsBar }
        ]
          .map(
            (s) => `
          <div class="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
            <p class="text-[11px] font-bold text-slate-700">${s.label}</p>
            <div class="flex items-center justify-center gap-2 mt-1">
              <button data-slot-key="${s.key}" data-delta="-1" class="slot-btn w-6 h-6 bg-white border rounded-lg text-xs font-bold">-</button>
              <span class="text-sm font-black">${s.val}</span>
              <button data-slot-key="${s.key}" data-delta="1" class="slot-btn w-6 h-6 bg-white border rounded-lg text-xs font-bold">+</button>
            </div>
          </div>`
          )
          .join('')}
      </div>
    </div>

    <div class="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
      <h4 class="text-xs font-bold uppercase text-slate-500">Cadastrar Novo Profissional no Pool</h4>
      <form id="new-staff-form" class="grid grid-cols-1 sm:grid-cols-4 gap-2">
        <input id="staff-name" required placeholder="Nome" class="border border-slate-300 rounded-xl px-3 py-2 text-xs" />
        <select id="staff-role" class="border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white">
          <option value="GARCOM">Garçom</option>
          <option value="COZINHA">Cozinha</option>
          <option value="BARMAN">Barman</option>
        </select>
        <input id="staff-phone" required placeholder="WhatsApp" class="border border-slate-300 rounded-xl px-3 py-2 text-xs" />
        <button type="submit" class="bg-slate-900 text-white font-bold text-xs py-2 rounded-xl">+ Cadastrar</button>
      </form>
    </div>

    <div class="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
      <h4 class="text-xs font-bold uppercase text-slate-500">Escalar para este Evento</h4>
      <div class="flex gap-2">
        <select id="assign-staff-select" class="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white">
          ${staffPool.map((s) => `<option value="${s.id}">${s.name} (${s.role})</option>`).join('')}
        </select>
        <button id="btn-assign-staff" class="bg-amber-500 text-slate-950 font-bold text-xs px-4 py-2 rounded-xl">+ Escalar</button>
      </div>

      <div class="divide-y divide-slate-100">
        ${assignments.length === 0 ? `<p class="text-xs text-slate-400 text-center py-4">Nenhum profissional escalado ainda.</p>` : ''}
        ${assignments
          .map(
            (a) => `
          <div class="py-2.5 flex items-center justify-between gap-2">
            <div>
              <p class="text-xs font-bold">${a.staffName}</p>
              <p class="text-[11px] text-slate-500">${a.assignedRole} • ${a.staffPhone}</p>
            </div>
            <div class="flex items-center gap-1.5">
              <span class="text-[11px] font-bold px-2.5 py-1 rounded-full ${a.confirmationStatus === 'CONFIRMADO' ? 'bg-emerald-100 text-emerald-800' : a.confirmationStatus === 'RECUSADO' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'}">${a.confirmationStatus}</span>
              <button data-copy-invite="${a.inviteToken}" data-staff-name="${a.staffName}" class="text-xs bg-slate-100 px-2.5 py-1 rounded-lg font-semibold">🔗 Link</button>
              <button data-remove-assign="${a.id}" class="text-xs text-rose-600 px-2 py-1 rounded-lg font-bold">&times;</button>
            </div>
          </div>`
          )
          .join('')}
      </div>
    </div>
  `;

  container.querySelectorAll('.slot-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const key = btn.dataset.slotKey;
      const delta = Number(btn.dataset.delta);
      const nextVal = Math.max(0, ev[key] + delta);
      await apiFetch(`/events/${ev.id}`, { method: 'PATCH', body: JSON.stringify({ [key]: nextVal }) });
      await loadAndRenderEscala();
    });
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
        await apiFetch(`/events/${ev.id}/assignments`, {
          method: 'POST',
          body: JSON.stringify({ staffMemberId })
        });
        showToast('Profissional escalado!');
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
    btn.addEventListener('click', async () => {
      await apiFetch(`/events/${ev.id}/assignments/${btn.dataset.removeAssign}`, { method: 'DELETE' });
      showToast('Removido da escala.');
      await loadAndRenderEscala();
    });
  });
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

document.getElementById('btn-manage-packages').addEventListener('click', () => {
  renderPackagesModal();
  document.getElementById('packages-modal').classList.remove('hidden');
});

document.getElementById('btn-close-packages').addEventListener('click', () => {
  document.getElementById('packages-modal').classList.add('hidden');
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

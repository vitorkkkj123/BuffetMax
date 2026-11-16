import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

process.env.SQLITE_PATH = ':memory:';
process.env.JWT_SECRET = 'test-secret-buffetmax';
process.env.NODE_ENV = 'test';

const { createApp } = await import('../src/app.js');
const { closeDb } = await import('../src/config/db.js');

let server;
let baseUrl;

async function api(path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  return { status: res.status, data };
}

describe('BuffetMax API Integration Tests', () => {
  before(async () => {
    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await closeDb();
  });

  it('GET /api/health returns ok', async () => {
    const res = await api('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.data.status, 'ok');
  });

  it('rejects unauthenticated access to /api/events', async () => {
    const res = await api('/api/events');
    assert.equal(res.status, 401);
  });

  it('runs full flow: auth, events, quote, multi-tenant isolation, staff & public invite', async () => {
    // 1. Register User A
    const regA = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Vitor',
        buffetName: 'Buffet Sabor & Arte',
        email: 'vitor@saborarte.com',
        password: 'password123',
        phone: '11999990000'
      })
    });
    assert.equal(regA.status, 201);
    assert.ok(regA.data.token);
    const tokenA = regA.data.token;

    // Duplicate email rejected
    const dup = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Vitor 2',
        buffetName: 'Outro',
        email: 'vitor@saborarte.com',
        password: 'password123'
      })
    });
    assert.equal(dup.status, 409);

    // 2. Create Event with Quote
    const createEv = await api('/api/events', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        title: 'Casamento Mariana & Lucas',
        clientName: 'Mariana',
        clientPhone: '11988887777',
        eventDate: '2026-11-28',
        location: 'Espaço Jardim',
        guestsCount: 120,
        totalValue: 16200,
        depositPaid: 8100,
        slotsWaiter: 4,
        slotsKitchen: 2,
        slotsBar: 1,
        quote: {
          packageName: 'Jantar Completo',
          pricePerGuest: 135,
          extras: [],
          extrasTotal: 0,
          depositPercentage: 0.5,
          calculatedTotal: 16200
        }
      })
    });
    assert.equal(createEv.status, 201);
    assert.equal(createEv.data.event.status, 'SINAL_PAGO');
    const eventId = createEv.data.event.id;

    // 3. Date conflict check
    const conflict = await api('/api/events/check-date?date=2026-11-28', {
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.equal(conflict.status, 200);
    assert.equal(conflict.data.hasConflict, true);

    // 4. Multi-tenant isolation (User B cannot read User A's event)
    const regB = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Outro Dono',
        buffetName: 'Buffet Concorrente',
        email: 'outro@buffet.com',
        password: 'password123'
      })
    });
    const tokenB = regB.data.token;
    const forbiddenRead = await api(`/api/events/${eventId}`, {
      headers: { Authorization: `Bearer ${tokenB}` }
    });
    assert.equal(forbiddenRead.status, 404);

    // 5. Staff creation & assignment
    const createStaff = await api('/api/staff', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        name: 'Carlos Eduardo',
        role: 'GARCOM',
        phone: '11991111001'
      })
    });
    assert.equal(createStaff.status, 201);
    const staffId = createStaff.data.staffMember.id;

    const assign = await api(`/api/events/${eventId}/assignments`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ staffMemberId: staffId })
    });
    assert.equal(assign.status, 201);
    const inviteToken = assign.data.assignment.inviteToken;
    assert.ok(inviteToken);

    // 6. Public invite lookup & confirmation (no financial data leaked)
    const pubGet = await api(`/api/public/invites/${inviteToken}`);
    assert.equal(pubGet.status, 200);
    assert.equal(pubGet.data.invite.staffName, 'Carlos Eduardo');
    assert.equal(pubGet.data.invite.totalValue, undefined);

    const pubPatch = await api(`/api/public/invites/${inviteToken}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'CONFIRMADO' })
    });
    assert.equal(pubPatch.status, 200);
    assert.equal(pubPatch.data.confirmationStatus, 'CONFIRMADO');

    // 7. Financial validation: depositPaid > totalValue rejected
    const invalidDeposit = await api(`/api/events/${eventId}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ depositPaid: 999999 })
    });
    assert.equal(invalidDeposit.status, 400);

    // 8. Configurable packages: seeded defaults + custom package creation
    const listPkgs = await api('/api/packages', {
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.equal(listPkgs.status, 200);
    assert.equal(listPkgs.data.packages.length, 3);

    const createPkg = await api('/api/packages', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        name: 'Coffee Break Corporativo',
        description: 'Salgados assados, frutas e café',
        pricePerGuest: 55
      })
    });
    assert.equal(createPkg.status, 201);
    assert.equal(createPkg.data.pkg.pricePerGuest, 55);

    // 9. Payment history & overpayment guard
    const addPay = await api(`/api/events/${eventId}/payments`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        amount: 4000,
        method: 'PIX',
        note: 'Parcela intermediária'
      })
    });
    assert.equal(addPay.status, 201);
    assert.equal(addPay.data.depositPaid, 12100);

    const overPay = await api(`/api/events/${eventId}/payments`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ amount: 50000, method: 'PIX' })
    });
    assert.equal(overPay.status, 400);

    // 10. Public contract endpoint (no operationalNotes leaked)
    const eventDetail = await api(`/api/events/${eventId}`, {
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.equal(eventDetail.status, 200);
    assert.equal(eventDetail.data.payments.length, 1);
    const contractToken = eventDetail.data.event.publicToken;
    assert.ok(contractToken);

    const pubContract = await api(`/api/public/contracts/${contractToken}`);
    assert.equal(pubContract.status, 200);
    assert.equal(pubContract.data.contract.buffetName, 'Buffet Sabor & Arte');
    assert.equal(pubContract.data.contract.operationalNotes, undefined);

    // 11. Staff date conflict detection on second event same date
    const secondEv = await api('/api/events', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        title: 'Aniversário VIP',
        clientName: 'Pedro',
        eventDate: '2026-11-28',
        location: 'Salão Central',
        guestsCount: 50,
        totalValue: 5000
      })
    });
    assert.equal(secondEv.status, 201);

    const staffCheck = await api(`/api/staff?date=2026-11-28&excludeEventId=${secondEv.data.event.id}`, {
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.equal(staffCheck.status, 200);
    assert.equal(staffCheck.data.staff[0].conflictingEvents.length, 1);
  });
});

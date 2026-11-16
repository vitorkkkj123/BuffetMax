-- BuffetMax PostgreSQL Schema (Fase 3 - Produção)
-- Compatível com Supabase / Neon

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  buffet_name VARCHAR(150) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  phone VARCHAR(20),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS packages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(255),
  price_per_guest NUMERIC(10, 2) NOT NULL CHECK (price_per_guest >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_packages_user ON packages(user_id);

CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(150) NOT NULL,
  client_name VARCHAR(120) NOT NULL,
  client_phone VARCHAR(20),
  event_date DATE NOT NULL,
  setup_time VARCHAR(10),
  start_time VARCHAR(10),
  location VARCHAR(200) NOT NULL,
  guests_count INTEGER NOT NULL CHECK (guests_count > 0),
  menu_summary TEXT,
  operational_notes TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'ORÇADO'
    CHECK (status IN ('ORÇADO', 'SINAL_PAGO', 'SEMANA_EVENTO', 'CONCLUIDO')),
  total_value NUMERIC(10, 2) NOT NULL CHECK (total_value >= 0),
  deposit_paid NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (deposit_paid >= 0),
  slots_waiter INTEGER NOT NULL DEFAULT 0 CHECK (slots_waiter >= 0),
  slots_kitchen INTEGER NOT NULL DEFAULT 0 CHECK (slots_kitchen >= 0),
  slots_bar INTEGER NOT NULL DEFAULT 0 CHECK (slots_bar >= 0),
  public_token UUID UNIQUE DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_events_user_date ON events(user_id, event_date);
CREATE INDEX IF NOT EXISTS idx_events_public_token ON events(public_token);

CREATE TABLE IF NOT EXISTS event_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  method VARCHAR(20) NOT NULL CHECK (method IN ('PIX', 'CARTAO', 'DINHEIRO', 'TRANSFERENCIA')),
  note VARCHAR(255),
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_event ON event_payments(event_id);

CREATE TABLE IF NOT EXISTS quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  package_name VARCHAR(100) NOT NULL,
  price_per_guest NUMERIC(10, 2) NOT NULL CHECK (price_per_guest >= 0),
  extras_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  extras_total NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (extras_total >= 0),
  deposit_percentage NUMERIC(4, 2) NOT NULL DEFAULT 0.50,
  calculated_total NUMERIC(10, 2) NOT NULL CHECK (calculated_total >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('GARCOM', 'COZINHA', 'BARMAN')),
  phone VARCHAR(20) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS event_staff_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  staff_member_id UUID NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
  assigned_role VARCHAR(20) NOT NULL CHECK (assigned_role IN ('GARCOM', 'COZINHA', 'BARMAN')),
  confirmation_status VARCHAR(20) NOT NULL DEFAULT 'PENDENTE'
    CHECK (confirmation_status IN ('PENDENTE', 'CONFIRMADO', 'RECUSADO')),
  invite_token UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  responded_at TIMESTAMPTZ,
  UNIQUE (event_id, staff_member_id)
);

CREATE INDEX IF NOT EXISTS idx_assignments_token ON event_staff_assignments(invite_token);

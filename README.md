# BuffetMax — Gestão Enxuta para Buffets e Eventos

Micro-SaaS desenvolvido na Incubadora de Produto (**De Zero a Produção**) para resolver três dores críticas de pequenos e médios buffets:
1. Orçamentos soltos no WhatsApp sem proposta formal nem trava de agenda.
2. Controle financeiro informal de sinal pago vs. saldo restante.
3. Escala caótica de equipe (garçons/cozinha) em grupos temporários de WhatsApp.

## Arquitetura

- **Back-end (`backend/`):** API REST em Node.js + Express, validação com Zod, autenticação JWT (`bcryptjs` + `jsonwebtoken`), segurança HTTP (`helmet`, `cors`) e suporte a **PostgreSQL** (`DATABASE_URL` via Supabase/Neon) ou **SQLite local** (`node:sqlite` em desenvolvimento/testes).
- **Front-end (`frontend/`):** Interface responsiva *Mobile-First* (HTML5, Tailwind CSS e JavaScript modular), otimizada para carregamento rápido em redes 4G durante eventos.
- **Protótipo Fase 2:** [prototipo-mvp.html](./prototipo-mvp.html)

## Como Rodar Localmente

### 1. Back-end
```bash
cd backend
cp .env.example .env
npm install
npm run dev
```
A API iniciará em `http://localhost:3001` (healthcheck em `GET /api/health`).

> **Banco de dados:** Se `DATABASE_URL` não estiver definido no `.env`, o servidor usa automaticamente um banco SQLite local em `backend/data/buffetmax.db` com as tabelas criadas na inicialização. Em produção, defina `DATABASE_URL` com sua string PostgreSQL (Supabase/Neon) e execute `backend/sql/schema.sql`.

### 2. Testes Automatizados
```bash
cd backend
npm test
```

## Variáveis de Ambiente (`backend/.env`)

Veja `backend/.env.example` para a lista completa de variáveis necessárias.

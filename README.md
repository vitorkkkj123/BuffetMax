# BuffetMax — Gestão Enxuta para Buffets e Eventos

Micro-SaaS desenvolvido na Incubadora de Produto (**De Zero a Produção**) para resolver três dores críticas de pequenos e médios buffets:
1. Orçamentos soltos no WhatsApp sem proposta formal/PDF nem trava de agenda.
2. Controle financeiro informal de sinal pago vs. saldo restante e parcelas.
3. Escala caótica de equipe (garçons/cozinha) em grupos temporários de WhatsApp.

## Arquitetura & Infraestrutura (Fase 5)

```mermaid
flowchart LR
    User["Celular / Navegador (HTTPS)"] --> Render["Render Web Service (Node.js + Express)"]
    Render --> Static["Front-end Estático (HTML5 + Tailwind CSS Compilado)"]
    Render --> API["API REST (/api/* — JWT + Zod + Rate Limit)"]
    API --> PG[("PostgreSQL Gerenciado (Neon / Supabase — SSL)")]
```

- **Back-end (`backend/`):** API REST em Node.js + Express, validação com Zod, autenticação JWT (`bcryptjs` + `jsonwebtoken`), segurança HTTP (`helmet`, `cors`, `express-rate-limit`), extrato de pagamentos, contrato público em PDF, detecção de conflito de agenda/equipe e suporte a **PostgreSQL** (`DATABASE_URL`) ou **SQLite local** (`node:sqlite` em dev/testes).
- **Front-end (`frontend/`):** Interface responsiva *Mobile-First* (HTML5, Tailwind CSS compilado em `styles.css`, JavaScript modular e ícones SVG), otimizada para carregamento rápido em redes 4G.
- **Protótipo Fase 2:** [prototipo-mvp.html](./prototipo-mvp.html)

## Como Rodar Localmente

### 1. Back-end + Front-end integrado
```bash
cd backend
cp .env.example .env
npm install
npm start
```
Acesse `http://localhost:3001` (o Express serve automaticamente o `frontend/` e a API em `/api/*`, com healthcheck em `GET /api/health`).

### 2. Recompilar CSS do Front-end (quando editar classes Tailwind)
```bash
cd frontend
npm install
npm run build:css
```

### 3. Testes Automatizados
```bash
cd backend
npm test
```

## Deploy em Produção (Render + Neon/Supabase)

1. Crie um banco **PostgreSQL gratuito** no [Neon](https://neon.tech) ou [Supabase](https://supabase.com) e copie a `DATABASE_URL`.
2. Suba este repositório no **GitHub**.
3. No [Render](https://render.com), clique em **New + → Blueprint**, selecione o repositório (o arquivo `render.yaml` configura build, migration automática `db:migrate`, start, `JWT_SECRET` e healthcheck `/api/health`).
4. Cole a sua `DATABASE_URL` na variável de ambiente solicitada pelo Render e clique em **Apply**.
5. Em ~2 minutos, sua URL pública com **HTTPS** estará no ar 24/7.

## Variáveis de Ambiente (`backend/.env`)

Veja `backend/.env.example` para a lista completa de variáveis necessárias.

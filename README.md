# BuffetMax — Gestão Enxuta para Buffets e Eventos

Micro-SaaS desenvolvido na Incubadora de Produto (**De Zero a Produção**) para resolver três dores críticas de pequenos e médios buffets:
1. Orçamentos soltos no WhatsApp sem proposta formal/PDF nem trava de agenda.
2. Controle financeiro informal de sinal pago vs. saldo restante e parcelas.
3. Escala caótica de equipe (garçons/cozinha) em grupos temporários de WhatsApp.

## Arquitetura

```mermaid
flowchart LR
    User["Celular / Navegador"] --> Server["Node.js + Express (porta 3001)"]
    Server --> Static["Front-end estático (HTML5 + Tailwind compilado)"]
    Server --> API["API REST /api/* (JWT + Zod + Rate Limit)"]
    API --> DB[("SQLite — arquivo buffetmax.db")]
```

- **Back-end (`backend/`):** Node.js + Express, validação com Zod, autenticação JWT (`bcryptjs` + `jsonwebtoken`), `helmet`, `cors`, `express-rate-limit`, extrato de pagamentos, contrato público imprimível em PDF e detecção de conflito de agenda/equipe.
- **Banco de dados:** **SQLite** nativo do Node (`node:sqlite`, requer **Node 22+**). O arquivo é criado e as tabelas são geradas automaticamente na primeira execução — nenhum servidor de banco para instalar.
- **Front-end (`frontend/`):** Mobile-First com HTML5, Tailwind CSS compilado, JavaScript modular e ícones SVG. É servido pelo próprio Express.
- **Protótipo da Fase 2:** [prototipo-mvp.html](./prototipo-mvp.html)

## Como rodar

```bash
cd backend
cp .env.example .env
npm install
npm start
```

Acesse `http://localhost:3001` (API em `/api/*`, healthcheck em `/api/health`). O banco fica em `backend/data/buffetmax.db` (ignorado pelo Git). Para mudar o local do arquivo, defina `SQLITE_PATH` no `.env`.

Para recompilar o CSS após editar classes Tailwind:

```bash
cd frontend
npm install
npm run build:css
```

Testes automatizados (usam SQLite em memória):

```bash
cd backend
npm test
```

## Deploy

Como o SQLite grava em um **arquivo**, a hospedagem precisa de **disco persistente**; plataformas serverless (ex.: Vercel) apagam o arquivo a cada execução e **não servem** para esta arquitetura.

- **Render:** o `render.yaml` já configura um disco de 1 GB em `/var/data` e `SQLITE_PATH=/var/data/buffetmax.db`. Disco persistente exige o plano pago *Starter*.
- **Alternativas:** Railway ou Fly.io com volume, ou uma VPS própria rodando `npm start`.
- Em produção defina `NODE_ENV=production` e um `JWT_SECRET` longo e aleatório.

## Variáveis de ambiente

Veja `backend/.env.example`.

# Sequenciamento de Produção

Sistema web para sequenciar a produção da fábrica de móveis a partir das OPs exportadas do ERP. É a versão interativa do **Mapa de Sequenciamento** em PDF:

- **PCP**: importa o CSV, vê a fila de cada máquina, sequencia automaticamente (entrega → OPs liberadas → componentes iguais juntos para economizar setup), reordena manualmente, aponta produção, imprime o mapa e cadastra máquinas e usuários.
- **Operador**: vê a fila da sua máquina (layout para tablet/celular) e aponta as peças produzidas.

Documentação do negócio:

- [Definição do projeto](docs/project-definition.md): requisitos, regras e critérios de aceitação.
- [Plano de implementação](docs/implementation-plan.md)
- [Layout do CSV](docs/csv-layout.md) e [exemplo com os dados do PDF](docs/exemplo-importacao.csv)

## Estrutura

```text
apps/backend    NestJS + DDD + Prisma 7 + PostgreSQL (porta 3000)
apps/frontend   React + Vite + shadcn/ui + TanStack (porta 5173)
packages/shared formatação compartilhada (durações "0D 00:00:00", números pt-BR)
```

## Primeiro uso

Requer Node.js 24.15+ e Docker.

```powershell
npm install
```

```powershell
npm run db:up
```

```powershell
npm run prisma:deploy -w @repo/backend
```

O `npm install` cria `apps/backend/.env` a partir do `.env.example`, que por enquanto já traz as senhas e chaves JWT de desenvolvimento (troque antes de usar em produção). Crie o primeiro usuário PCP (`SEED_PCP_EMAIL`/`SEED_PCP_PASSWORD`):

```powershell
npm run db:seed -w @repo/backend
```

```powershell
npm run dev
```

Abra http://localhost:5173, entre com o usuário PCP e importe `docs/exemplo-importacao.csv` para ver o sistema com os dados do PDF.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | backend e frontend em modo desenvolvimento |
| `npm run build` / `typecheck` / `lint` / `test` | verificações de todo o monorepo |
| `npm run test:e2e` | testes HTTP do backend |
| `npm run db:up` / `db:stop` | inicia/para o PostgreSQL do projeto (porta 5433) |

## API

Requisições de exemplo em [apps/backend/requests.http](apps/backend/requests.http) (para a extensão REST Client).

| Rota | Quem acessa |
|---|---|
| `POST /sessions` | público (login) |
| `GET /me` | logado |
| `GET/POST /users`, `PUT /users/:id` | PCP |
| `GET /machines` | logado |
| `POST /machines`, `PATCH /machines/:id` | PCP |
| `GET /machines/:id/queue` | PCP ou operador da máquina |
| `POST /machines/:id/sequence` | PCP |
| `GET /machines/:id/map?from=AAAA-MM-DD&to=AAAA-MM-DD` | PCP |
| `POST /production-orders/import` `{ csv }` | PCP |
| `PATCH /production-orders/:id/position` `{ position }` | PCP |
| `POST /production-orders/:id/entries` `{ quantity }` | PCP ou operador da máquina |

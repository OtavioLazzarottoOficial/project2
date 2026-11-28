# Sequenciamento de Produção

Sistema web para sequenciar a produção da fábrica de móveis a partir das OPs exportadas do ERP. É a versão interativa do **Mapa de Sequenciamento** em PDF:

- **PCP**: importa o Mapa de Sequenciamento em PDF do ERP (ou um CSV), vê a fila de cada máquina, sequencia automaticamente (entrega → OPs liberadas → componentes iguais juntos para economizar setup), reordena manualmente, aponta produção, imprime o mapa e cadastra máquinas e usuários.
- **Operador**: vê a fila da sua máquina (layout para tablet/celular) e aponta as peças produzidas.

Documentação do negócio:

- [Definição do projeto](docs/project-definition.md): requisitos, regras e critérios de aceitação.
- [Plano de implementação](docs/implementation-plan.md)
- [Importação pelo PDF](docs/pdf-layout.md) (formato principal)
- [Layout do CSV](docs/csv-layout.md) (alternativa) e [exemplo com os dados do PDF](docs/exemplo-importacao.csv)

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

Abra http://localhost:5173, entre com o usuário PCP e importe os PDFs do Mapa de Sequenciamento exportados do ERP (um por máquina, vários de uma vez). Sem PDF à mão, `docs/exemplo-importacao.csv` traz os mesmos dados do mapa de referência.

## Plano diário e semana

- A semana de produção vai de **segunda a sexta**. Entregas no sábado ou no domingo contam na semana da segunda anterior.
- O plano diário (tela Sequenciamento, visão "Plano diário") distribui a fila, na ordem atual, pelos dias úteis a partir de hoje. Cada dia tem `horas × produtividade` de trabalho. O setup acontece inteiro no dia em que a OP começa, e uma OP que não cabe continua no dia seguinte com as peças restantes.
- A capacidade fica em `apps/backend/.env`. Os valores padrão são 8,8 h a 80%, o que dá 7,04 h úteis por dia:

```text
FACTORY_DAILY_HOURS=8.8
FACTORY_EFFICIENCY_PERCENT=80
```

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
| `GET /dashboard` (andamento por máquina: fila, semana corrente, apontado hoje) | PCP |
| `GET /machines` | logado |
| `POST /machines`, `PATCH /machines/:id` | PCP |
| `GET /machines/:id/queue` | PCP ou operador da máquina |
| `POST /machines/:id/sequence` | PCP |
| `GET /machines/:id/map?from=AAAA-MM-DD&to=AAAA-MM-DD` | PCP |
| `POST /production-orders/import/pdf` multipart `files` (PDFs) | PCP |
| `GET /imports` (arquivos importados) / `DELETE /imports/:id` (exclui o arquivo e as OPs dele) | PCP |
| `POST /production-orders/import` `{ csv }` | PCP |
| `PATCH /production-orders/:id/position` `{ position }` | PCP |
| `POST /production-orders/:id/entries` `{ quantity }` | PCP ou operador da máquina |

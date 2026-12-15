# Plano de implementação

## Próxima entrega

PCP importa o CSV de OPs, sequencia e imprime o mapa; operador vê a fila da máquina e aponta produção. Considerada entregue quando CA-001..CA-008 forem verificados com o CSV de referência (`docs/exemplo-importacao.csv`).

## Tarefas em ordem de implementação

| ID | Tarefa | Refs | Depende | Conclusão | Status |
|---|---|---|---|---|---|
| T-001 | Base do monorepo (Turborepo, backend NestJS/DDD, frontend React, shared, Postgres via Compose) | RNF-001, RNF-004 | — | build, typecheck, lint e testes da base passando; `/connection` responde | concluída |
| T-002 | Domínio de usuários + sessão (`POST /sessions`), papéis PCP/Operador, seed do PCP inicial | RF-001, RF-002, RN-010, CA-001 | T-001 | testes de caso de uso + login real pelo frontend | concluída |
| T-003 | Domínio de máquinas e OPs: entidade OP, cálculos (saldo, m², m³, tempos, status atraso/atividade anterior) | RN-008, RN-009, RN-012, RN-013 | T-001 | testes unitários com valores do PDF | concluída |
| T-004 | Importação CSV (parser, validação por linha, upsert, criação de máquina) | RF-004, RN-001..RN-005, CA-002, CA-003 | T-003 | importar `exemplo-importacao.csv` gera 31 OPs | concluída |
| T-005 | Sequenciamento automático + reordenação manual | RF-005, RF-006, RN-006, RN-007, RN-014, CA-004, CA-005 | T-003 | testes de ordenação | concluída |
| T-006 | Fila da máquina e apontamento | RF-007, RF-008, RN-011, CA-006, CA-007 | T-002, T-005 | testes de caso de uso + HTTP | concluída |
| T-007 | Mapa de Sequenciamento e resumos | RF-009, CA-008 | T-004 | totais iguais ao PDF | concluída (serraria: ver questão em aberto) |
| T-008 | Frontend: login, importação, máquinas, fila/sequência (PCP), fila do operador, mapa imprimível, usuários | RF-001..RF-009, RNF-001, RNF-002 | T-002..T-007 | fluxo completo verificado no navegador | concluída |
| T-009 | Cadastro de produtos e peças (domínio, Prisma, rotas `/products`, telas `/produtos`) | RF-010 | T-003 | testes de caso de uso, E2E HTTP e integração em PostgreSQL isolado | concluída |

## Acompanhamento

Verificação de 27/11/2026:

- Backend: 53 testes unitários (domínio e casos de uso, incluindo os totais do PDF) e 13 testes E2E (fluxo HTTP pelo módulo Nest real, com repositórios em memória, papéis, 401/403/422).
- Frontend: 25 testes; typecheck e lint sem avisos.
- Teste manual no navegador com PostgreSQL real: login PCP, importação das 31 OPs, sequenciamento automático, mover OP da posição 31 para a 1, apontamento (com bloqueio acima do saldo), mapa 01–27/11 (Nec 4.054; T. Produção 1D 05:19:20 menos as 20 peças apontadas), cadastro de operador, fila do operador em tela de celular, bloqueio do operador nas telas e rotas do PCP.
- A impressão (`window.print`) não foi conferida em papel/PDF; o CSS de impressão (A4 paisagem, sem menu) está em `apps/frontend/src/index.css`.

Pendências conhecidas:

- Conflito concorrente de e-mail ou nome de máquina único (dois cadastros simultâneos) gera erro 500 em vez de 409; a verificação prévia cobre o uso normal.
- O token vale 12 h; mudanças de papel, máquina ou desativação só valem no próximo login.

Verificação de 09/12/2026 (T-009, cadastro de produtos):

- Backend: 20 testes de caso de uso de produtos, 3 E2E HTTP (CRUD, 400/404/409, 403 operador, 401) e um teste de integração no PostgreSQL num banco temporário (gravar, editar mantendo o id da peça, código repetido, excluir), apagado em seguida. Migration `products` aplicada no banco de desenvolvimento.
- Frontend: testes do rascunho do produto; typecheck e lint sem avisos. As telas não foram conferidas no navegador.
- Pendência: dois cadastros simultâneos com o mesmo código geram 500 em vez de 409 (mesmo caso do e-mail e do nome de máquina).

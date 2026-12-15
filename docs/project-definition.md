# Definição do projeto — Sequenciamento de Produção

## Contexto e objetivo

Fábrica de móveis em madeira maciça (Renar). Hoje o PCP gera no ERP um **Mapa de Sequenciamento** em PDF por centro de trabalho (ex.: `PO CNC Bacci Jet 798`), agrupado por data de entrega, com tempos, quantidades e resumos por data, por lote e para a serraria. O documento é estático: não permite reordenar a fila, não recebe o realizado do chão de fábrica e não mostra o saldo em tempo real.

Objetivo: um sistema web em que o PCP importa as OPs exportadas do ERP (o próprio PDF do mapa; CSV como alternativa), obtém uma sequência automática por máquina, ajusta manualmente, e os operadores veem a fila da sua máquina e apontam o que produziram. O mapa (mesmo conteúdo do PDF) é gerado a partir do estado atual.

Referência: `PO CNC Bacci Jet 798 (2).pdf` (mapa de 19/11/2026, período 01/11 a 27/11/2026).

## Escopo

### Primeira entrega (confirmado)

- Login com dois papéis: PCP e Operador.
- Cadastro de máquinas (centros de trabalho) — criadas automaticamente pela importação e editáveis.
- Importação de OPs pelo PDF do Mapa de Sequenciamento (um ou vários, um por máquina — ver `docs/pdf-layout.md`) ou por CSV no layout do PDF.
- Sequenciamento automático por máquina + reordenação manual.
- Fila do operador e apontamento de quantidade realizada.
- Mapa de Sequenciamento na tela e para impressão, com resumos por data, por lote e para a serraria.

### Futuro (sugestões, não aprovadas)

- Sequenciamento com capacidade (horas por turno) e previsão de término por OP.
- Importação de `.xlsx` e integração direta com o ERP.
- Exportar apontamentos para o ERP.
- Apontamento de refugo, paradas e início/fim de OP.

## Atores e glossário

| Termo | Significado |
|---|---|
| **PCP** | Planejamento e Controle da Produção. Importa OPs, sequencia, cadastra usuários e máquinas, imprime o mapa. |
| **Operador** | Usuário vinculado a uma máquina. Vê a fila dela e aponta produção. |
| **Máquina / Centro de trabalho** | Recurso onde a OP é executada (ex.: `PO CNC Bacci Jet 798`). |
| **OP** | Ordem de produção de **um componente** para **um lote** (ex.: 42045571). Chave única vinda do ERP. |
| **Produto** | Móvel ao qual o componente pertence (ex.: `8190 - Espelho 2000x1015mm - Palm Gr`). |
| **Programação / Lote** | Data de programação e número do lote do ERP (ex.: `01/11/2026 - 1144`). |
| **Componente** | Peça a fabricar (ex.: `734224 - Montante Lat. Espelho Palm Groove`). |
| **Dimensões** | Comprimento × largura × espessura em mm. |
| **Bitola** | Matéria-prima da serraria de onde sai a peça (ex.: `Ripa de 42x42 mm (39x40)`). |
| **Nec / Rea / Sal** | Quantidade necessária, realizada e saldo (Nec − Rea). |
| **Atv. Anterior** | Quantidade já realizada na atividade/máquina anterior do roteiro — indica se há peças disponíveis. |
| **PC/Ciclo** | Peças por ciclo de máquina (informativo). |
| **T.Setup** | Tempo de preparação da máquina para o componente. |
| **T. para 1 PC** | Tempo de produção de uma peça. |
| **Apontamento** | Registro, pelo operador, de uma quantidade produzida numa OP. |

## Requisitos funcionais

- **RF-001** Autenticar usuário por e-mail e senha; o token identifica papel e máquina. (CA-001)
- **RF-002** PCP cadastra, edita e desativa usuários (nome, e-mail, senha, papel, máquina do operador). (RN-010)
- **RF-003** PCP lista e renomeia máquinas. (RN-004)
- **RF-004** PCP importa os PDFs do Mapa de Sequenciamento (ou um CSV) de OPs; o sistema valida todas as OPs, mostra os erros por OP (arquivo, página e OP no PDF; linha no CSV) e só grava se não houver erro. (RN-001..RN-005, CA-002, CA-003)
- **RF-005** PCP executa o sequenciamento automático das OPs pendentes de uma máquina. (RN-006, CA-004)
- **RF-006** PCP reordena manualmente a fila (mover uma OP para outra posição). (RN-007, CA-005)
- **RF-007** Operador vê a fila da sua máquina na ordem sequenciada, com status de atraso e de atividade anterior. PCP vê a fila de qualquer máquina. (RN-008, RN-009)
- **RF-008** Operador aponta quantidade produzida numa OP da sua máquina. (RN-011, CA-006, CA-007)
- **RF-009** Gerar o Mapa de Sequenciamento de uma máquina para um período de datas de entrega, com grupos por data, totais, resumo por data, por lote e para serraria, imprimível. (RN-012..RN-014, CA-008)
- **RF-010** PCP cadastra, edita, desativa e exclui produtos (código único, nome) com as peças que os compõem: código, descrição, dimensões C x L x E (mm), quantidade por produto, bitola opcional, máquina, setup, tempo por peça e peças por ciclo. Uma peça que passa por duas máquinas tem uma linha por máquina; a mesma peça não se repete na mesma máquina. Base para, no futuro, montar o sequenciamento sem importar do ERP. (09/12/2026) A importação do sequenciamento cadastra automaticamente os produtos e peças que ainda não existem; peças sem quantidade por produto ou com dados divergentes ficam "a conferir" (12/12/2026).

## Regras de negócio

- **RN-001** Uma OP é identificada pelo número do ERP. Reimportar uma OP existente atualiza os dados de planejamento (produto, componente, dimensões, bitola, data de entrega, Nec, Atv. Anterior, tempos, máquina).
- **RN-002** Na reimportação, o realizado permanece o do sistema, exceto quando o Rea do CSV for maior — nesse caso assume o do CSV. *(hipótese assumida, ver questões em aberto)*
- **RN-003** Nec > 0; Rea ≥ 0 e Rea ≤ Nec; Atv. Anterior ≥ 0; PC/Ciclo ≥ 1; tempos no formato `HH:MM:SS`; dimensões `C x L x E mm`; datas `dd/mm/aaaa`. Linha inválida rejeita a importação inteira.
- **RN-004** Máquina inexistente informada no CSV é criada automaticamente com esse nome.
- **RN-005** OP nova entra no fim da fila da máquina; reimportação mantém a posição atual (se mudar de máquina, vai ao fim da nova fila).
- **RN-006** Sequenciamento automático das OPs com saldo > 0, nesta prioridade:
  1. data de entrega mais antiga primeiro (atrasadas ficam naturalmente no topo);
  2. dentro da mesma data, OPs **liberadas** antes das **parciais** e estas antes das **bloqueadas** (RN-009);
  3. dentro desses grupos, OPs do mesmo componente ficam juntas (economiza setup), ordenadas pela primeira data de programação/lote;
  4. desempate por lote e número da OP.
- **RN-007** A ordem manual vale até o PCP executar o sequenciamento automático novamente.
- **RN-008** OP **atrasada** quando data de entrega < data de referência (hoje). Destacada em vermelho.
- **RN-009** Status da atividade anterior: **liberada** se Atv. Anterior ≥ Saldo; **parcial** se 0 < Atv. Anterior < Saldo; **bloqueada** se Atv. Anterior = 0 (verde / amarelo / vermelho).
- **RN-010** Operador deve estar vinculado a uma máquina. E-mail único.
- **RN-011** Apontamento: quantidade inteira > 0 e ≤ saldo; somente em OP da máquina do operador (PCP pode apontar em qualquer uma). Registra usuário e data/hora. OP com saldo 0 é **concluída** e sai da fila.
- **RN-012** m² = valor da coluna `m2` do CSV quando informado (o ERP usa regras próprias, ex.: pés 410×59×59 aparecem com o dobro); senão C × L × Nec / 10⁶. Volume m³ = C × L × E × qtd / 10⁹.
- **RN-013** T. Produção = Saldo × T. para 1 PC (no PDF, com Rea = 0, equivale a Nec × T. para 1 PC). T.Setup do grupo = soma do setup das OPs. Duração formatada como `nD HH:MM:SS`.
- **RN-014** Na fila sequenciada, o **setup efetivo** só é contado quando o componente muda em relação à OP anterior.

## Requisitos não funcionais

- **RNF-001** Aplicação web em português (pt-BR); PCP em desktop, operador em tablet/celular (layout responsivo).
- **RNF-002** Mapa imprimível em A4 paisagem pelo navegador.
- **RNF-003** CSV em UTF-8 (com ou sem BOM) ou Windows-1252, separador `;` (padrão Excel BR) ou `,`, decimal com vírgula.
- **RNF-004** Senhas com hash bcrypt; API protegida por JWT RS256; acesso por papel.
- **RNF-005** Volume esperado: centenas de OPs por máquina por mês — sem metas de desempenho definidas.

## Critérios de aceitação

- **CA-001** Dado usuário ativo, ao logar com senha correta recebe token; senha errada retorna 401 sem token.
- **CA-002** Dado o PDF de referência (ou um CSV com as suas 31 linhas), ao importar, 31 OPs são criadas na máquina `PO CNC Bacci Jet 798`, e o mapa mostra Nec total 4.054 e T. Produção total `1D 05:19:20`.
- **CA-003** Dado um CSV com uma linha com Rea > Nec, ao importar, nada é gravado e o erro aponta a linha e o campo.
- **CA-004** Dadas OPs de datas 25/11 e 12/11, após sequenciar, a de 12/11 vem antes; na mesma data, OP liberada vem antes da bloqueada; OPs do mesmo componente ficam adjacentes.
- **CA-005** Ao mover a OP da posição 5 para a 1, a fila passa a exibi-la primeiro e as demais deslocam uma posição.
- **CA-006** Dada OP com saldo 56, ao apontar 20, Rea = 20 e Sal = 36; ao apontar 36, a OP é concluída e sai da fila.
- **CA-007** Apontar 0, valor negativo, maior que o saldo, ou em OP de outra máquina é rejeitado sem alterar a OP.
- **CA-008** O mapa do período 01/11–27/11/2026 reproduz os grupos, totais, resumo por data e resumo por lote do PDF de referência. O resumo da serraria agrupa o volume (m³, RN-012) por bitola.

## Decisões e questões em aberto

### Decisões confirmadas (usuário, 26/11/2026)

- Sistema fullstack: monorepo NestJS/DDD + PostgreSQL + React.
- Usuários: PCP + operadores, com apontamento do realizado.
- Sequência automática com ajuste manual.
- Entrada por CSV usando o layout de colunas do PDF (ver `docs/csv-layout.md`).

### Hipóteses assumidas (validar)

- RN-002 (realizado na reimportação) e RN-005 (posição de OP nova).
- RN-013: PC/Ciclo não entra no cálculo de tempo — confirmado pelos números do PDF (ex.: 48 × 00:00:30 = 00:24:00 com PC/Ciclo 2).
- Data de referência para atraso = data atual do servidor.

### Questões em aberto

- Formato real exportado pelo ERP (enviar um exemplo para ajustar o mapeamento) — afeta RF-004.
- Apontamentos devem ser devolvidos ao ERP? Como? — entrega futura.
- O operador pode produzir mais que a Atv. Anterior permite? Hoje é só alerta visual.
- Resumo da serraria: com o volume líquido das peças, as bitolas `Ripa 73x32`, `73x22` e `50x22` batem com o PDF, mas `Finger 19mm` e `Ripa 42x42` não. Provavelmente o ERP usa a dimensão bruta ou um fator de aproveitamento por bitola. Qual é a regra? Afeta RF-009.
- A bitola de cada componente no CSV de exemplo foi inferida e precisa ser conferida.

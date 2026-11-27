# Layout do CSV de importação de OPs

Primeira linha: cabeçalho (nomes abaixo, sem diferenciar maiúsculas/acentos). Separador `;` (ou `,`), decimais com vírgula.

| Coluna | Obrigatória | Exemplo | Observação |
|---|---|---|---|
| `maquina` | sim | `PO CNC Bacci Jet 798` | Criada se não existir |
| `produto` | sim | `8190 - Espelho 2000x1015mm - Palm Gr` | |
| `programacao` | sim | `01/11/2026` | dd/mm/aaaa |
| `lote` | sim | `1144` | |
| `op` | sim | `42045571` | Chave única |
| `componente` | sim | `734224 - Montante Lat. Espelho Palm Groove` | Código antes do primeiro ` - ` agrupa no sequenciamento |
| `dimensoes` | sim | `1880 x 60 x 29 mm` | C x L x E |
| `m2` | não | `6,32` | m² total da OP como no ERP; vazio = C × L × Nec |
| `bitola` | não | `Ripa de 73x32mm (31,5x68)` | Resumo da serraria |
| `data_entrega` | sim | `12/11/2026` | |
| `nec` | sim | `56` | |
| `rea` | não | `0` | padrão 0 |
| `atv_anterior` | não | `56` | padrão 0 |
| `pc_ciclo` | não | `1` | padrão 1 |
| `t_setup` | sim | `00:10:00` | HH:MM:SS |
| `t_peca` | sim | `00:01:00` ou `00:00:19,5` | HH:MM:SS, aceita fração de segundo (T. para 1 PC) |

Exemplo completo com os dados do PDF de referência: [`exemplo-importacao.csv`](exemplo-importacao.csv).

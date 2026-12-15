# Importação pelo PDF "Mapa de Sequenciamento"

Formato principal de importação. O PCP envia o PDF que o ERP gera por centro de trabalho, do jeito que sai do sistema. Pode enviar vários de uma vez, um por máquina. A importação é tudo ou nada (RN-003): se qualquer OP de qualquer arquivo tiver erro, nada é gravado.

API: `POST /production-orders/import/pdf`, multipart, campo `files` (até 20 arquivos de até 10 MB cada). A resposta é igual à da importação por CSV. No erro 422, cada item traz `source`, por exemplo `PO CNC Bacci Jet 798.pdf, pág. 3, OP 42040569`.

## O que é lido

| No PDF | Vira | Observação |
|---|---|---|
| Linha acima de "Data Entrega" (ex.: `PO CNC Bacci Jet 798`) | `maquina` | Criada se não existir |
| `Data Entrega dd/mm/aaaa` do grupo | `data_entrega` | Vale também para as OPs que continuam na página seguinte |
| 1ª coluna | `produto` | Quebras de linha viram espaço. O `\|` no fim do nome é removido |
| `Prog - Lote` (`01/11/2026 - 1144`) | `programacao`, `lote` | |
| `OP`, `Componente`, `Dimensoes`, `m2` | `op`, `componente`, `dimensoes`, `m2` | |
| `Atv. Anterior`, `Nec`, `Rea`, `PC/Ciclo`, `T.Setup` | mesmas colunas do CSV | Em grupos `QNT`, `Qtd Pendente` e `Sal` não são importados (Sal = Nec − Rea) |
| `T. Para 1 PC` | `t_peca` | Ver abaixo |

**Unidade do grupo.** Depois da data de entrega vem a unidade de `Nec`, `Rea` e `Sal`: `QNT` (peças) ou, por exemplo, `LINEAR` (metros). Fora de `QNT`, as peças da OP estão em `Qtd Pendente`, e é sobre ela que o ERP calcula o T. Produção. Nesses grupos, `nec` recebe `Qtd Pendente` e `rea` é convertido de metros para peças pela medida de cada peça (Nec ÷ Qtd Pendente), arredondado. `Atv. Anterior` já vem em peças.

Linhas de total, "Resumo Por Data", "Resumo Por Lotes" e "Resumo Para Serraria" são ignoradas.

**Tempo por peça.** O PDF mostra o tempo sem a fração de segundo: 19,5 s aparece como `00:00:19`. Como T. Produção = Sal × T. para 1 PC (RN-013) é exato, o leitor recupera a fração dividindo T. Produção por Sal, desde que o resultado arredonde para o valor exibido. Sem isso, os totais do mapa não bateriam com o PDF.

**Bitola.** O PDF não traz a bitola de cada OP, só o resumo da serraria. OPs criadas pelo PDF ficam sem bitola. Na reimportação de uma OP que já existe, a bitola cadastrada (vinda do CSV) é mantida.

## Cadastro de produtos

Depois de gravar as OPs, a importação (PDF ou CSV) completa o cadastro de produtos (RF-010). Uma falha aqui não desfaz a importação.

- Produto `9638BN - Cama King ...` → código `9638BN` e nome. Peça `683118 - Barra Laminada` → código `683118` e descrição. O que não está no formato "código - nome" é ignorado e aparece no resumo.
- Produto que não existe é criado. Produto que existe ganha só as peças (por máquina) que ainda não tem. Nada do que já está cadastrado é alterado.
- Dimensões, máquina, setup, tempo por peça e peças por ciclo vêm da OP. O tempo por peça é o da OP com mais peças, que tem a fração mais exata. A bitola fica vazia no PDF.
- Quantidade por produto: Nec da OP ÷ quantidade do lote na planilha de prazos por lote, quando o lote tem esse produto e a divisão é inteira. Sem isso, fica vazia. Importar a planilha de lotes depois preenche as quantidades que ficaram vazias, pelas OPs desses lotes, quando todos os lotes dão o mesmo valor. Quantidade já cadastrada nunca é alterada.
- A peça fica **a conferir** quando falta a quantidade por produto ou quando as OPs trazem dimensões ou tempos diferentes (diferença de tempo por peça a partir de 0,5 s) ou quantidades diferentes entre lotes. O aviso some quando o PCP marca "Conferido" no cadastro e salva.

## Requisitos do arquivo

- PDF com texto selecionável. PDF escaneado (imagem) não tem texto e é recusado com "Nenhuma OP encontrada".
- Layout do Mapa de Sequenciamento do ERP. Se uma OP for reconhecida mas suas colunas não puderem ser lidas, o erro aponta arquivo, página e OP.

## Conferência

Com os três mapas de 19/11/2026 (Jet 798, Artist e Artist B), as 90 OPs importadas reproduzem os totais impressos em cada PDF: Nec, T.Setup e T. Produção. As 31 OPs do Jet 798 batem campo a campo com [`exemplo-importacao.csv`](exemplo-importacao.csv). O CSV continua aceito como alternativa ([layout](csv-layout.md)).

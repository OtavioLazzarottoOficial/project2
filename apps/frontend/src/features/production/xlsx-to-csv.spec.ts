import { describe, expect, it } from 'vitest'
import { isLotScheduleSheet, readXlsx, sheetLineName, sheetToCsv } from './xlsx-to-csv'

async function deflate(bytes: Uint8Array<ArrayBuffer>) {
  const stream = new ReadableStream<BufferSource>({
    start(controller) {
      controller.enqueue(bytes)
      controller.close()
    },
  }).pipeThrough(new CompressionStream('deflate-raw'))

  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** Monta um ZIP (deflate) mínimo, como o do Google Planilhas/Excel. */
async function zip(files: Record<string, string>) {
  const encoder = new TextEncoder()
  const locals: Uint8Array[] = []
  const centrals: Uint8Array[] = []
  let offset = 0

  for (const [name, content] of Object.entries(files)) {
    const nameBytes = encoder.encode(name)
    const data = await deflate(encoder.encode(content))
    const local = new Uint8Array(30 + nameBytes.length + data.length)
    const view = new DataView(local.buffer)

    view.setUint32(0, 0x04034b50, true)
    view.setUint16(8, 8, true)
    view.setUint32(18, data.length, true)
    view.setUint16(26, nameBytes.length, true)
    local.set(nameBytes, 30)
    local.set(data, 30 + nameBytes.length)

    const central = new Uint8Array(46 + nameBytes.length)
    const centralView = new DataView(central.buffer)

    centralView.setUint32(0, 0x02014b50, true)
    centralView.setUint16(10, 8, true)
    centralView.setUint32(20, data.length, true)
    centralView.setUint16(28, nameBytes.length, true)
    centralView.setUint32(42, offset, true)
    central.set(nameBytes, 46)

    locals.push(local)
    centrals.push(central)
    offset += local.length
  }

  const centralSize = centrals.reduce((total, item) => total + item.length, 0)
  const end = new Uint8Array(22)
  const endView = new DataView(end.buffer)

  endView.setUint32(0, 0x06054b50, true)
  endView.setUint16(10, centrals.length, true)
  endView.setUint32(12, centralSize, true)
  endView.setUint32(16, offset, true)

  const parts = [...locals, ...centrals, end]
  const result = new Uint8Array(parts.reduce((total, item) => total + item.length, 0))
  let position = 0

  for (const part of parts) {
    result.set(part, position)
    position += part.length
  }

  return result.buffer
}

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
const R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
const strings = [
  'Produto',
  'Lote',
  'QTD',
  'Usi',
  'EBM Real',
  'ok',
  'CAMA HARBOR',
  '26 e 27',
  'Total',
]
const s = (ref: string, text: string) => `<c r="${ref}" t="s"><v>${strings.indexOf(text)}</v></c>`

const workbook = await zip({
  'xl/workbook.xml': `<workbook ${NS} ${R}><sheets>
    <sheet name="Dash" sheetId="1" r:id="rId1"/>
    <sheet name="linha_Montados " sheetId="2" r:id="rId2"/>
  </sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    <Relationship Id="rId1" Target="worksheets/sheet1.xml"/>
    <Relationship Id="rId2" Target="worksheets/sheet2.xml"/>
  </Relationships>`,
  'xl/sharedStrings.xml': `<sst ${NS}>${strings.map((text) => `<si><t>${text}</t></si>`).join('')}</sst>`,
  'xl/styles.xml': `<styleSheet ${NS}>
    <numFmts><numFmt numFmtId="164" formatCode="d/m"/></numFmts>
    <cellXfs><xf numFmtId="0"/><xf numFmtId="16"/><xf numFmtId="164"/><xf numFmtId="10"/></cellXfs>
  </styleSheet>`,
  'xl/worksheets/sheet1.xml': `<worksheet ${NS}><sheetData>
    <row r="1">${s('A1', 'Total')}<c r="B1"><v>3</v></c></row>
  </sheetData></worksheet>`,
  'xl/worksheets/sheet2.xml': `<worksheet ${NS}><sheetData>
    <row r="2">${s('A2', 'Produto')}${s('B2', 'Lote')}${s('C2', 'QTD')}${s('D2', 'Usi')}${s('E2', 'EBM Real')}</row>
    <row r="3">${s('A3', 'CAMA HARBOR')}<c r="B3"><v>1148.0</v></c><c r="C3" s="3"><v>0.5</v></c>${s('D3', 'ok')}<c r="E3" s="1"><v>45621.0</v></c></row>
    <row r="4"><c r="A4" t="inlineStr"><is><t>MESA; "A"</t></is></c><c r="B4" t="str"><v>1150</v></c><c r="D4" s="2"><v>46139</v></c>${s('E4', '26 e 27')}<c r="F4" t="e"><v>#REF!</v></c></row>
    <row r="6"><c r="A6"/></row>
  </sheetData></worksheet>`,
})

describe('readXlsx', () => {
  it('lê as abas com textos, números, datas e erros já calculados', async () => {
    const [dash, montados] = await readXlsx(workbook)

    expect(dash).toMatchObject({ name: 'Dash', hidden: false, rows: [['Total', '3']] })
    expect(montados.rows).toEqual([
      [],
      ['Produto', 'Lote', 'QTD', 'Usi', 'EBM Real'],
      ['CAMA HARBOR', '1148', '0,5', 'ok', '2024-11-25'],
      ['MESA; "A"', '1150', '', '2026-04-27', '26 e 27', '#REF!'],
      [],
      [''],
    ])
    expect(isLotScheduleSheet(dash)).toBe(false)
    expect(isLotScheduleSheet(montados)).toBe(true)
    expect(sheetLineName(montados.name)).toBe('Linha montados')
  })

  it('converte a aba em CSV com ";" e aspas onde precisa, sem linhas vazias no fim', async () => {
    const [, montados] = await readXlsx(workbook)

    expect(sheetToCsv(montados).split('\n')).toEqual([
      '',
      'Produto;Lote;QTD;Usi;EBM Real',
      'CAMA HARBOR;1148;"0,5";ok;2024-11-25',
      '"MESA; ""A""";1150;;2026-04-27;26 e 27;#REF!',
    ])
  })

  it('recusa arquivo que não é ZIP', async () => {
    await expect(readXlsx(new TextEncoder().encode('a;b').buffer)).rejects.toThrow('.xlsx')
  })
})

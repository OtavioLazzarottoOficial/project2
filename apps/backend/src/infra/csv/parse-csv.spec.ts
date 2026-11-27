import { describe, expect, it } from 'vitest';
import { normalizeHeader, parseCsv } from './parse-csv.ts';

describe('parseCsv', () => {
  it('lê ponto e vírgula, remove BOM, normaliza cabeçalhos e numera as linhas', () => {
    const rows = parseCsv(
      '﻿Máquina;Data Entrega;Atv. Anterior\r\nCNC;12/11/2026;56\r\n\r\nCNC;13/11/2026;0\r\n',
    );

    expect(rows).toEqual([
      {
        line: 2,
        values: {
          maquina: 'CNC',
          data_entrega: '12/11/2026',
          atv_anterior: '56',
        },
      },
      {
        line: 4,
        values: {
          maquina: 'CNC',
          data_entrega: '13/11/2026',
          atv_anterior: '0',
        },
      },
    ]);
  });

  it('aceita vírgula como separador e campos entre aspas', () => {
    const rows = parseCsv('op,componente\n1,"Trav. Sup., Inf. ""A"""');

    expect(rows[0].values).toEqual({
      op: '1',
      componente: 'Trav. Sup., Inf. "A"',
    });
  });

  it('mapeia os títulos do mapa do ERP para o layout', () => {
    expect(normalizeHeader('T. Para 1 PC')).toBe('t_peca');
    expect(normalizeHeader('PC/Ciclo')).toBe('pc_ciclo');
    expect(normalizeHeader('T.Setup')).toBe('t_setup');
    expect(normalizeHeader('Dimensões')).toBe('dimensoes');
  });
});

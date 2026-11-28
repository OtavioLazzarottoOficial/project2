import { describe, expect, it } from 'vitest';
import { dayRangeIn, todayIn } from './factory-date.ts';

describe('datas da fábrica', () => {
  it('hoje no fuso da fábrica', () => {
    // 01:30 UTC de 28/11 ainda é 27/11 em São Paulo (UTC-3).
    expect(todayIn('America/Sao_Paulo', new Date('2026-11-28T01:30:00Z'))).toBe(
      '2026-11-27',
    );
  });

  it('início e fim do dia no fuso da fábrica', () => {
    expect(dayRangeIn('America/Sao_Paulo', '2026-11-27')).toEqual({
      from: new Date('2026-11-27T03:00:00.000Z'),
      to: new Date('2026-11-28T03:00:00.000Z'),
    });
    expect(dayRangeIn('UTC', '2026-12-31')).toEqual({
      from: new Date('2026-12-31T00:00:00.000Z'),
      to: new Date('2027-01-01T00:00:00.000Z'),
    });
  });

  it('dia com mudança de horário de verão', () => {
    // Nova York: 08/03/2026 tem 23 horas (2h → 3h).
    const { from, to } = dayRangeIn('America/New_York', '2026-03-08');

    expect(from).toEqual(new Date('2026-03-08T05:00:00.000Z'));
    expect(to).toEqual(new Date('2026-03-09T04:00:00.000Z'));
  });
});

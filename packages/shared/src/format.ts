/**
 * Formatação usada no Mapa de Sequenciamento (padrão do ERP), compartilhada
 * entre backend e frontend. Sem dependências de framework.
 */

const pad = (value: number) => String(value).padStart(2, '0');

/** Segundos → "HH:MM:SS" (horas podem passar de 24). */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  return `${pad(hours)}:${pad(minutes)}:${pad(seconds % 60)}`;
}

/** Segundos → "nD HH:MM:SS", como nos totais do mapa (ex.: "1D 05:19:20"). */
export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const days = Math.floor(seconds / 86400);

  return `${days}D ${formatClock(seconds % 86400)}`;
}

/** Número no padrão brasileiro com casas fixas (ex.: 1.300,00). */
export function formatNumber(value: number, fractionDigits = 2): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

/** "AAAA-MM-DD" → "dd/mm/aaaa" (sem conversão de fuso). */
export function formatCalendarDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');

  if (!year || !month || !day) {
    return isoDate;
  }

  return `${day}/${month}/${year}`;
}

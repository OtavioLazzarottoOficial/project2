const CLOCK_PATTERN = /^\s*(\d{1,4}):([0-5]\d):([0-5]\d(?:[.,]\d{1,3})?)\s*$/;

/**
 * Converte "HH:MM:SS" ou "HH:MM:SS,s" em segundos; null se inválido.
 * Horas podem passar de 23. Fração de segundo é aceita porque o ERP mostra
 * o tempo por peça arredondado (ex.: 19,5 s aparece como 00:00:19).
 */
export function parseClockDuration(value: string): number | null {
  const match = CLOCK_PATTERN.exec(value);

  if (!match) {
    return null;
  }

  return (
    Number(match[1]) * 3600 +
    Number(match[2]) * 60 +
    Number(match[3].replace(',', '.'))
  );
}

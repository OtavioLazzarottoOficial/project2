import type { LotSchedule } from '../../enterprise/lot-schedule.ts';
import type { ProductionOrder } from '../../enterprise/production-order.ts';

/** "9638BN - Cama King Grain Montauk" → código e nome. */
const CODE_AND_NAME = /^(\S+)\s+-\s+(\S[\s\S]*)$/;

/** Separa "código - nome" (produto) ou "código - descrição" (peça). */
export function splitCodeAndName(text: string) {
  const match = CODE_AND_NAME.exec(text.trim());

  return match ? { code: match[1], name: match[2].trim() } : null;
}

/** Lotes da planilha agrupados pelo número do lote. */
export function groupSchedulesByLot(schedules: LotSchedule[]) {
  const byLot = new Map<string, LotSchedule[]>();

  for (const schedule of schedules) {
    const list = byLot.get(schedule.lot) ?? [];

    list.push(schedule);
    byLot.set(schedule.lot, list);
  }

  return byLot;
}

/**
 * Peças da OP por unidade do produto: Nec ÷ quantidade do lote na planilha.
 * Usa o lote cujo produto começa pelo código; se o lote tiver um produto só,
 * usa ele. `null` quando não há lote, quantidade ou a divisão não é inteira.
 */
export function quantityPerProduct(
  order: ProductionOrder,
  productCode: string,
  schedulesByLot: Map<string, LotSchedule[]>,
) {
  const schedules = schedulesByLot.get(order.lot) ?? [];
  const code = productCode.toLowerCase();
  const sameProduct = schedules.filter((schedule) => {
    const text = schedule.product.trim().toLowerCase();

    return (
      text.startsWith(code) &&
      (text.length === code.length || /^[\s-]/.test(text.slice(code.length)))
    );
  });
  const schedule =
    sameProduct.length === 1
      ? sameProduct[0]
      : schedules.length === 1
        ? schedules[0]
        : null;
  const lotQuantity = schedule?.quantity ?? null;

  if (!lotQuantity || lotQuantity <= 0) return null;

  const perProduct = order.required_qty / lotQuantity;

  return Number.isInteger(perProduct) && perProduct >= 1 ? perProduct : null;
}

import type { NewOrderInput } from './production-api'
import { parseDurationInput } from './time-input'

export interface NewOrderDraft {
  number: string
  product: string
  lot: string
  component: string
  dimensions: string
  gauge: string
  schedule_date: string
  due_date: string
  required_qty: string
  previous_activity_qty: string
  pieces_per_cycle: string
  setup: string
  piece: string
}

const DIMENSIONS = /^\s*\d+([.,]\d+)?\s*x\s*\d+([.,]\d+)?\s*x\s*\d+([.,]\d+)?\s*(mm)?\s*$/i

/** Valida o rascunho; devolve a OP ou a lista de erros por campo. */
export function readNewOrder(
  draft: NewOrderDraft,
  machineId: string,
): { input: NewOrderInput } | { errors: Partial<Record<keyof NewOrderDraft, string>> } {
  const errors: Partial<Record<keyof NewOrderDraft, string>> = {}
  const int = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : null)
  const required = int(draft.required_qty)
  const previous =
    draft.previous_activity_qty.trim() === '' ? required : int(draft.previous_activity_qty)
  const pieces = int(draft.pieces_per_cycle)
  const setup = parseDurationInput(draft.setup)
  const piece = parseDurationInput(draft.piece)

  for (const key of ['number', 'product', 'lot', 'component'] as const) {
    if (!draft[key].trim()) errors[key] = 'Obrigatório.'
  }
  if (!DIMENSIONS.test(draft.dimensions))
    errors.dimensions = 'Use C x L x E, ex.: 420 x 60 x 19 mm.'
  if (!draft.schedule_date) errors.schedule_date = 'Obrigatório.'
  if (!draft.due_date) errors.due_date = 'Obrigatório.'
  if (!required || required < 1) errors.required_qty = 'Inteiro maior que zero.'
  if (draft.previous_activity_qty.trim() !== '' && previous === null)
    errors.previous_activity_qty = 'Inteiro a partir de 0.'
  if (!pieces || pieces < 1) errors.pieces_per_cycle = 'Inteiro a partir de 1.'
  if (setup === null) errors.setup = 'Use HH:MM:SS ou segundos.'
  if (piece === null || piece <= 0) errors.piece = 'Use HH:MM:SS ou segundos (maior que zero).'

  if (Object.keys(errors).length > 0) return { errors }

  const dimensions = draft.dimensions.trim().replace(/\s*mm\s*$/i, '')

  return {
    input: {
      machine_id: machineId,
      number: draft.number.trim(),
      product: draft.product.trim(),
      lot: draft.lot.trim(),
      component: draft.component.trim(),
      dimensions: `${dimensions} mm`,
      gauge: draft.gauge.trim() || null,
      schedule_date: draft.schedule_date,
      due_date: draft.due_date,
      required_qty: required as number,
      previous_activity_qty: previous as number,
      pieces_per_cycle: pieces as number,
      setup_seconds: setup as number,
      piece_seconds: piece as number,
    },
  }
}

import { formatDurationInput, parseDurationInput } from '../production/time-input'
import type { Product, ProductComponentInput, ProductInput } from './products-api'

/** Linha de peça como o PCP digita (tudo texto). */
export interface ComponentDraft {
  /** Chave da linha na tela. */
  key: string
  /** Id da peça salva (vazio em peça nova). */
  id: string
  component_code: string
  component: string
  dimensions: string
  quantity_per_product: string
  gauge: string
  machine_id: string
  setup: string
  piece: string
  pieces_per_cycle: string
  /** Aviso do cadastro automático; vazio depois que o PCP confere. */
  review_note: string
}

export interface ProductDraft {
  code: string
  name: string
  active: boolean
  components: ComponentDraft[]
}

export type ComponentField = Exclude<keyof ComponentDraft, 'key' | 'id' | 'review_note'>

export interface ProductDraftErrors {
  code?: string
  name?: string
  components?: string
  rows: Record<string, Partial<Record<ComponentField, string>>>
}

const DIMENSIONS =
  /^\s*(\d+(?:[.,]\d+)?)\s*x\s*(\d+(?:[.,]\d+)?)\s*x\s*(\d+(?:[.,]\d+)?)\s*(?:mm)?\s*$/i

let sequence = 0

const newKey = () => `row-${++sequence}`

export function emptyComponent(machine_id = ''): ComponentDraft {
  return {
    key: newKey(),
    id: '',
    component_code: '',
    component: '',
    dimensions: '',
    quantity_per_product: '1',
    gauge: '',
    machine_id,
    setup: '',
    piece: '',
    pieces_per_cycle: '1',
    review_note: '',
  }
}

const formatNumber = (value: number) => String(value).replace('.', ',')

export function draftFromProduct(product?: Product): ProductDraft {
  if (!product) {
    return { code: '', name: '', active: true, components: [emptyComponent()] }
  }

  return {
    code: product.code,
    name: product.name,
    active: product.active,
    components: product.components.map((item) => ({
      key: newKey(),
      id: item.id,
      component_code: item.component_code,
      component: item.component,
      dimensions: `${formatNumber(item.length_mm)} x ${formatNumber(item.width_mm)} x ${formatNumber(item.thickness_mm)}`,
      quantity_per_product:
        item.quantity_per_product === null ? '' : String(item.quantity_per_product),
      gauge: item.gauge ?? '',
      machine_id: item.machine_id,
      setup: formatDurationInput(item.setup_seconds),
      piece: formatDurationInput(item.piece_seconds),
      pieces_per_cycle: String(item.pieces_per_cycle),
      review_note: item.review_note ?? '',
    })),
  }
}

/** Copia a linha (nova peça, mesma máquina e tempos) para agilizar o cadastro. */
export function duplicateComponent(row: ComponentDraft): ComponentDraft {
  return { ...row, key: newKey(), id: '', review_note: '' }
}

const positiveInt = (value: string) => {
  const text = value.trim()

  return /^\d+$/.test(text) && Number(text) >= 1 ? Number(text) : null
}

/** Valida o rascunho; devolve o produto para salvar ou os erros por campo. */
export function readProductDraft(
  draft: ProductDraft,
): { input: ProductInput } | { errors: ProductDraftErrors } {
  const errors: ProductDraftErrors = { rows: {} }
  const components: ProductComponentInput[] = []
  const seen = new Set<string>()

  if (!draft.code.trim()) errors.code = 'Obrigatório.'
  if (!draft.name.trim()) errors.name = 'Obrigatório.'
  if (draft.components.length === 0) errors.components = 'Cadastre ao menos uma peça.'

  for (const row of draft.components) {
    const rowErrors: Partial<Record<ComponentField, string>> = {}
    const dimensions = DIMENSIONS.exec(row.dimensions)
    // Vazio = quantidade ainda não conhecida (a peça fica para conferir).
    const quantityText = row.quantity_per_product.trim()
    const quantity = quantityText ? positiveInt(quantityText) : null
    const pieces = positiveInt(row.pieces_per_cycle)
    const setup = parseDurationInput(row.setup)
    const piece = parseDurationInput(row.piece)
    const sizes = dimensions?.slice(1, 4).map((value) => Number(value.replace(',', '.')))

    if (!row.component_code.trim()) rowErrors.component_code = 'Obrigatório.'
    if (!row.component.trim()) rowErrors.component = 'Obrigatório.'
    if (!sizes || sizes.some((value) => value <= 0)) rowErrors.dimensions = 'Use C x L x E.'
    if (quantityText && quantity === null) rowErrors.quantity_per_product = 'Inteiro ≥ 1.'
    if (!row.machine_id) rowErrors.machine_id = 'Escolha.'
    if (setup === null) rowErrors.setup = 'HH:MM:SS.'
    if (piece === null || piece <= 0) rowErrors.piece = 'Maior que zero.'
    if (pieces === null) rowErrors.pieces_per_cycle = 'Inteiro ≥ 1.'

    const duplicateKey = `${row.component_code.trim().toLowerCase()}|${row.machine_id}`

    if (row.component_code.trim() && row.machine_id && seen.has(duplicateKey)) {
      rowErrors.component_code = 'Repetida na máquina.'
    }

    seen.add(duplicateKey)

    if (Object.keys(rowErrors).length > 0) {
      errors.rows[row.key] = rowErrors
      continue
    }

    const [length_mm, width_mm, thickness_mm] = sizes as number[]

    components.push({
      ...(row.id ? { id: row.id } : {}),
      component_code: row.component_code.trim(),
      component: row.component.trim(),
      length_mm,
      width_mm,
      thickness_mm,
      quantity_per_product: quantity,
      gauge: row.gauge.trim() || null,
      machine_id: row.machine_id,
      setup_seconds: setup as number,
      piece_seconds: piece as number,
      pieces_per_cycle: pieces as number,
      review_note: row.review_note.trim() || null,
    })
  }

  if (errors.code || errors.name || errors.components || Object.keys(errors.rows).length > 0) {
    return { errors }
  }

  return {
    input: {
      code: draft.code.trim(),
      name: draft.name.trim(),
      active: draft.active,
      components,
    },
  }
}

/**
 * Tempo de máquina de uma unidade do produto, por máquina: peças × tempo e a
 * soma dos setups. Linhas incompletas ficam de fora.
 */
export function totalsByMachine(rows: ComponentDraft[]) {
  const totals = new Map<string, { seconds: number; setup: number }>()

  for (const row of rows) {
    const piece = parseDurationInput(row.piece)
    const setup = parseDurationInput(row.setup) ?? 0
    const quantity = positiveInt(row.quantity_per_product)

    if (!row.machine_id || piece === null || quantity === null) continue

    const current = totals.get(row.machine_id) ?? { seconds: 0, setup: 0 }

    totals.set(row.machine_id, {
      seconds: current.seconds + piece * quantity,
      setup: current.setup + setup,
    })
  }

  return [...totals].map(([machine_id, value]) => ({ machine_id, ...value }))
}

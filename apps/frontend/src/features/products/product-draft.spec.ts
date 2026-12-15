import { describe, expect, it } from 'vitest'
import {
  type ProductDraft,
  draftFromProduct,
  emptyComponent,
  readProductDraft,
  totalsByMachine,
} from './product-draft'
import type { Product } from './products-api'

function draft(overrides: Partial<ProductDraft> = {}): ProductDraft {
  return {
    code: ' 9685A ',
    name: ' Cômoda 6 Gavetas ',
    active: true,
    components: [
      {
        ...emptyComponent('m1'),
        component_code: '691620',
        component: 'Travessa Frontal',
        dimensions: '704 x 88 x 33,5 mm',
        quantity_per_product: '2',
        gauge: ' ',
        setup: '00:26:40',
        piece: '33',
        pieces_per_cycle: '1',
      },
    ],
    ...overrides,
  }
}

describe('rascunho do produto', () => {
  it('converte o rascunho no produto para salvar', () => {
    const result = readProductDraft(draft())

    expect(result).toEqual({
      input: {
        code: '9685A',
        name: 'Cômoda 6 Gavetas',
        active: true,
        components: [
          {
            component_code: '691620',
            component: 'Travessa Frontal',
            length_mm: 704,
            width_mm: 88,
            thickness_mm: 33.5,
            quantity_per_product: 2,
            gauge: null,
            machine_id: 'm1',
            setup_seconds: 1600,
            piece_seconds: 33,
            pieces_per_cycle: 1,
            review_note: null,
          },
        ],
      },
    })
  })

  it('aponta os erros por linha e peça repetida na mesma máquina', () => {
    const base = draft().components[0]
    const bad = { ...base, key: 'bad', dimensions: '704 x 88', piece: '0', machine_id: '' }
    const repeated = { ...base, key: 'rep' }
    const result = readProductDraft(draft({ code: '', components: [base, repeated, bad] }))

    expect('errors' in result && result.errors).toMatchObject({
      code: 'Obrigatório.',
      rows: {
        rep: { component_code: 'Repetida na máquina.' },
        bad: { dimensions: expect.any(String), piece: expect.any(String), machine_id: 'Escolha.' },
      },
    })
  })

  it('exige ao menos uma peça', () => {
    const result = readProductDraft(draft({ components: [] }))

    expect('errors' in result && result.errors.components).toBeTruthy()
  })

  it('carrega um produto salvo mantendo o id das peças', () => {
    const product: Product = {
      id: 'p1',
      code: 'A',
      name: 'Produto',
      active: false,
      needs_review: false,
      created_at: '',
      updated_at: null,
      components: [
        {
          id: 'c1',
          component_code: '1',
          component: 'Pé',
          length_mm: 410,
          width_mm: 59.5,
          thickness_mm: 59,
          dimensions: '',
          quantity_per_product: 4,
          gauge: null,
          machine_id: 'm1',
          setup_seconds: 1,
          piece_seconds: 19.5,
          pieces_per_cycle: 2,
          review_note: null,
          needs_review: false,
        },
      ],
    }
    const loaded = draftFromProduct(product)

    expect(loaded.components[0]).toMatchObject({
      id: 'c1',
      dimensions: '410 x 59,5 x 59',
      setup: '00:00:01',
      piece: '00:00:19,5',
    })

    const result = readProductDraft(loaded)

    expect('input' in result && result.input.components[0]).toMatchObject({
      id: 'c1',
      width_mm: 59.5,
      piece_seconds: 19.5,
    })
  })

  it('aceita peça sem quantidade por produto e mantém o aviso da importação', () => {
    const loaded = draftFromProduct({
      id: 'p1',
      code: '9638BN',
      name: 'Cama King',
      active: true,
      needs_review: true,
      created_at: '',
      updated_at: null,
      components: [
        {
          id: 'c1',
          component_code: '683118',
          component: 'Barra',
          length_mm: 2032,
          width_mm: 180,
          thickness_mm: 22,
          dimensions: '',
          quantity_per_product: null,
          gauge: null,
          machine_id: 'm1',
          setup_seconds: 60,
          piece_seconds: 8,
          pieces_per_cycle: 7,
          review_note: 'Tempos diferentes entre OPs.',
          needs_review: true,
        },
      ],
    })

    expect(loaded.components[0]).toMatchObject({
      quantity_per_product: '',
      review_note: 'Tempos diferentes entre OPs.',
    })

    const result = readProductDraft(loaded)

    expect('input' in result && result.input.components[0]).toMatchObject({
      quantity_per_product: null,
      review_note: 'Tempos diferentes entre OPs.',
    })

    const reviewed = readProductDraft({
      ...loaded,
      components: [{ ...loaded.components[0], quantity_per_product: '2', review_note: '' }],
    })

    expect('input' in reviewed && reviewed.input.components[0]).toMatchObject({
      quantity_per_product: 2,
      review_note: null,
    })
  })

  it('soma o tempo de máquina de uma unidade por máquina', () => {
    const row = (machine_id: string, setup: string, piece: string, quantity: string) => ({
      ...emptyComponent(machine_id),
      setup,
      piece,
      quantity_per_product: quantity,
    })

    expect(
      totalsByMachine([
        row('m1', '00:10:00', '30', '4'),
        row('m1', '', '10', '1'),
        row('m2', '60', '5', '2'),
        row('m2', '60', '', '2'),
      ]),
    ).toEqual([
      { machine_id: 'm1', seconds: 130, setup: 600 },
      { machine_id: 'm2', seconds: 10, setup: 60 },
    ])
  })
})

import { Entity } from '../../../core/entities/entity.ts';
import type { UniqueEntityID } from '../../../core/entities/unique-entity-id.ts';
import type { Optional } from '../../../core/types/optional.ts';
import type { CalendarDate } from './object-values/calendar-date.ts';

/** Setores da fábrica, na ordem do fluxo. */
export const SECTORS = [
  'otm',
  'pre_corte',
  'usinagem',
  'lixacao',
  'montagem',
  'pintura',
  'embalagem',
] as const;

export type Sector = (typeof SECTORS)[number];

/**
 * Prazo de um setor na planilha de lotes: `DONE` ("ok", já saiu), `DATE`
 * (data em que o lote tem que sair) ou `UNKNOWN` (vazio, "#VALUE!", texto).
 */
export interface SectorTarget {
  status: 'DONE' | 'DATE' | 'UNKNOWN';
  date: CalendarDate | null;
  /** Valor como estava na célula. */
  raw: string;
}

export type SectorTargets = Partial<Record<Sector, SectorTarget>>;

export interface LotScheduleProps {
  /** Linha de produção (ex.: "Linha dos montados"); cada planilha é uma linha. */
  line: string;
  lot: string;
  product: string;
  quantity: number | null;
  sectors: SectorTargets;
  /** Linha do arquivo de onde veio, para conferência. */
  source_line: number;
  imported_at: Date;
}

/**
 * Lote da planilha de PCP com o prazo de saída de cada setor. Reimportar a
 * planilha de uma linha substitui todos os lotes daquela linha.
 */
export class LotSchedule extends Entity<LotScheduleProps> {
  get line() {
    return this.props.line;
  }

  get lot() {
    return this.props.lot;
  }

  get product() {
    return this.props.product;
  }

  get quantity() {
    return this.props.quantity;
  }

  get sectors(): SectorTargets {
    return structuredClone(this.props.sectors);
  }

  get source_line() {
    return this.props.source_line;
  }

  get imported_at() {
    return new Date(this.props.imported_at);
  }

  sector(sector: Sector): SectorTarget {
    return (
      this.props.sectors[sector] ?? { status: 'UNKNOWN', date: null, raw: '' }
    );
  }

  static create(
    props: Optional<LotScheduleProps, 'imported_at'>,
    id?: UniqueEntityID,
  ) {
    return new LotSchedule(
      {
        line: props.line.trim(),
        lot: props.lot.trim(),
        product: props.product.trim(),
        quantity: props.quantity,
        sectors: structuredClone(props.sectors),
        source_line: props.source_line,
        imported_at: new Date(props.imported_at ?? new Date()),
      },
      id,
    );
  }
}

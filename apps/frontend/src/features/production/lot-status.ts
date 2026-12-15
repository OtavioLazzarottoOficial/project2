import { formatCalendarDate } from '@repo/shared/format'
import {
  BadgeCheckIcon,
  CalendarCheckIcon,
  CheckCircle2Icon,
  CircleDashedIcon,
  CircleHelpIcon,
  ClockAlertIcon,
  type LucideIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { LotConference, LotStatus } from './lot-conference'

export interface StatusMeta {
  label: string
  icon: LucideIcon
  /** Cor do selo e da borda do card. */
  tone: string
  card: string
}

export const STATUS: Record<LotStatus, StatusMeta> = {
  late: {
    label: 'Atrasa na usinagem',
    icon: ClockAlertIcon,
    tone: 'bg-late-soft text-late-fg',
    card: 'border-l-4 border-l-late',
  },
  overdue: {
    label: 'OPs com entrega vencida',
    icon: TriangleAlertIcon,
    tone: 'bg-late-soft text-late-fg',
    card: 'border-l-4 border-l-late',
  },
  divergent: {
    label: 'Planilha "ok", mas há saldo',
    icon: CircleHelpIcon,
    tone: 'bg-warn-soft text-warn-fg',
    card: 'border-l-4 border-l-warn',
  },
  on_time: {
    label: 'No prazo',
    icon: CalendarCheckIcon,
    tone: 'bg-muted text-muted-foreground',
    card: '',
  },
  confirmed: {
    label: 'Ok (confirmado pelo PCP)',
    icon: BadgeCheckIcon,
    tone: 'bg-ok-soft text-ok-fg',
    card: '',
  },
  completed: {
    label: 'Usinado nas máquinas',
    icon: CheckCircle2Icon,
    tone: 'bg-ok-soft text-ok-fg',
    card: '',
  },
  done: {
    label: 'Usinagem concluída',
    icon: CheckCircle2Icon,
    tone: 'bg-ok-soft text-ok-fg',
    card: '',
  },
  no_orders: {
    label: 'OPs ainda não importadas',
    icon: CircleDashedIcon,
    tone: 'bg-muted text-muted-foreground',
    card: '',
  },
  no_date: {
    label: 'Sem data Usi na planilha',
    icon: CircleDashedIcon,
    tone: 'bg-muted text-muted-foreground',
    card: '',
  },
}

export const STATUS_ORDER: LotStatus[] = [
  'late',
  'overdue',
  'divergent',
  'on_time',
  'no_orders',
  'no_date',
  'completed',
  'confirmed',
  'done',
]

/** Situações agrupadas para o resumo da conferência (e o filtro). */
export const STATUS_GROUPS = [
  { key: 'late', label: 'Atrasam', statuses: ['late', 'overdue'], tone: 'late' },
  { key: 'warn', label: 'Atenção', statuses: ['divergent'], tone: 'warn' },
  { key: 'on_time', label: 'No prazo', statuses: ['on_time'], tone: undefined },
  { key: 'ok', label: 'Ok', statuses: ['done', 'completed', 'confirmed'], tone: 'ok' },
  { key: 'other', label: 'Sem dados', statuses: ['no_orders', 'no_date'], tone: undefined },
] as const satisfies ReadonlyArray<{
  key: string
  label: string
  statuses: readonly LotStatus[]
  tone: 'late' | 'warn' | 'ok' | undefined
}>

export type StatusGroupKey = (typeof STATUS_GROUPS)[number]['key']

export const shortDate = (date: string) => formatCalendarDate(date).slice(0, 5)
export const daysLabel = (days: number) => (days === 1 ? '1 dia' : `${days} dias`)

export function statusDetail(item: LotConference) {
  switch (item.status) {
    case 'late':
      return `Termina ${daysLabel(item.days)} depois do prazo`
    case 'on_time':
      return item.days > 0 ? `Folga de ${daysLabel(item.days)}` : 'Termina no dia do prazo'
    case 'overdue':
      return 'OPs do lote estão nos atrasados do sequenciamento'
    case 'divergent':
      return `${item.orders.length} OP(s) ainda com saldo`
    case 'confirmed':
      return item.orders.length
        ? `Ok dado pelo PCP · ${item.orders.length} OP(s) ainda com saldo no sequenciamento`
        : 'Ok dado pelo PCP'
    case 'completed':
      return 'Todas as OPs do lote já foram produzidas nas máquinas'
    case 'no_orders':
      return 'Nenhuma OP deste lote foi importada nas máquinas'
    case 'no_date':
      return item.raw_targets.some(Boolean)
        ? `Usi na planilha: "${item.raw_targets.filter(Boolean).join('", "')}"`
        : 'Coluna Usi em branco'
    default:
      return 'A planilha marca "ok" e não há saldo'
  }
}

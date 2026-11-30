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
    tone: 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400',
    card: 'border-l-4 border-l-red-500 bg-red-50 ring-red-300 hover:bg-red-100/70 dark:bg-red-950/30 dark:ring-red-900 dark:hover:bg-red-950/50',
  },
  overdue: {
    label: 'OPs com entrega vencida',
    icon: TriangleAlertIcon,
    tone: 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400',
    card: 'border-l-4 border-l-red-500 bg-red-50 ring-red-300 hover:bg-red-100/70 dark:bg-red-950/30 dark:ring-red-900 dark:hover:bg-red-950/50',
  },
  divergent: {
    label: 'Planilha "ok", mas há saldo',
    icon: CircleHelpIcon,
    tone: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-400',
    card: 'border-l-4 border-l-amber-500 bg-amber-50 ring-amber-300 hover:bg-amber-100/70 dark:bg-amber-950/30 dark:ring-amber-900 dark:hover:bg-amber-950/50',
  },
  on_time: {
    label: 'No prazo',
    icon: CalendarCheckIcon,
    tone: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-400',
    card: 'border-l-4 border-l-sky-500 bg-sky-50 ring-sky-300 hover:bg-sky-100/70 dark:bg-sky-950/30 dark:ring-sky-900 dark:hover:bg-sky-950/50',
  },
  confirmed: {
    label: 'Ok (confirmado pelo PCP)',
    icon: BadgeCheckIcon,
    tone: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400',
    card: 'border-l-4 border-l-emerald-500 bg-emerald-50 ring-emerald-300 hover:bg-emerald-100/70 dark:bg-emerald-950/30 dark:ring-emerald-900 dark:hover:bg-emerald-950/50',
  },
  completed: {
    label: 'Usinado nas máquinas',
    icon: CheckCircle2Icon,
    tone: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400',
    card: 'border-l-4 border-l-emerald-500 bg-emerald-50 ring-emerald-300 hover:bg-emerald-100/70 dark:bg-emerald-950/30 dark:ring-emerald-900 dark:hover:bg-emerald-950/50',
  },
  done: {
    label: 'Usinagem concluída',
    icon: CheckCircle2Icon,
    tone: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400',
    card: 'border-l-4 border-l-emerald-500 bg-emerald-50 ring-emerald-300 hover:bg-emerald-100/70 dark:bg-emerald-950/30 dark:ring-emerald-900 dark:hover:bg-emerald-950/50',
  },
  no_orders: {
    label: 'OPs ainda não importadas',
    icon: CircleDashedIcon,
    tone: 'bg-muted text-muted-foreground',
    card: 'hover:bg-muted/50',
  },
  no_date: {
    label: 'Sem data Usi na planilha',
    icon: CircleDashedIcon,
    tone: 'bg-muted text-muted-foreground',
    card: 'hover:bg-muted/50',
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

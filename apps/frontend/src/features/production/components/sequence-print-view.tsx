import { formatCalendarDate, formatClock, formatNumber } from '@repo/shared/format'
import { cn } from '@/lib/utils'
import { hours, weekdayName } from '../plan-format'
import type { PlanRow } from '../daily-plan'
import type { QueueOrder } from '../production-api'
import {
  buildSequencePrint,
  cleanProduct,
  groupSequenceByDay,
  type MachineSequence,
  type SequencePrintSection,
} from '../sequence-print'

const DAY_MS = 86_400_000

/** Dias corridos de `from` até `to` (datas ISO). */
function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)
}

function shortDate(iso: string) {
  return formatCalendarDate(iso).slice(0, 5)
}

/** Quantidade de peças: inteiro, sem ",00". */
function pieces(value: number) {
  return formatNumber(value, 0)
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`
}

const TONE = {
  day: { bar: 'bg-[#1e3a6e] text-white', label: '' },
  late: { bar: 'bg-[#b42318] text-white', label: 'Atrasadas sem dia definido' },
  hold: { bar: 'bg-[#475467] text-white', label: 'Para reorganizar — sem dia definido' },
} as const

interface SequencePrintViewProps {
  orders: QueueOrder[]
  referenceDate: string
  capacitySeconds: number
  machineName?: string
}

/**
 * Folha do sequenciamento para imprimir (A4 paisagem): um bloco por dia, como
 * o PCP sequenciou, com a máquina e o dia sempre visíveis. Atraso em destaque
 * suave (faixa vermelha na linha e na entrega), não a linha inteira pintada.
 */
export function SequencePrintView({
  orders,
  referenceDate,
  capacitySeconds,
  machineName,
}: SequencePrintViewProps) {
  const sections = buildSequencePrint(orders, referenceDate, capacitySeconds)
  const days = sections.filter((section) => section.kind === 'day')
  const totalSeconds = days.reduce((total, day) => total + day.used_seconds, 0)
  const totalOrders = new Set(days.flatMap((day) => day.rows.map((row) => row.order.id))).size
  const pending = sections.filter((section) => section.kind !== 'day')

  return (
    <article className="mx-auto grid max-w-[1120px] gap-5 bg-white p-8 font-sans text-[11px] leading-snug text-[#101828] shadow-sm print:max-w-none print:p-0 print:shadow-none">
      <header className="flex items-start justify-between gap-6 border-b-2 border-[#1e3a6e] pb-3">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.12em] text-[#475467] uppercase">
            Sequenciamento de produção
          </p>
          <h1 className="text-2xl font-bold text-[#1e3a6e]">{machineName}</h1>
        </div>
        <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 text-right text-[11px]">
          <dt className="text-[#475467]">Emitido em</dt>
          <dd className="font-semibold">{formatCalendarDate(referenceDate)}</dd>
          {days.length > 0 && (
            <>
              <dt className="text-[#475467]">Período</dt>
              <dd className="font-semibold">
                {formatCalendarDate(days[0].date)} a {formatCalendarDate(days.at(-1)!.date)}
              </dd>
            </>
          )}
          <dt className="text-[#475467]">Carga</dt>
          <dd className="font-semibold">
            {plural(totalOrders, 'OP', 'OPs')} · {hours(totalSeconds)}
          </dd>
        </dl>
      </header>

      {sections.length > 0 && (
        <nav aria-label="Resumo dos dias" className="flex flex-wrap gap-1.5">
          {days.map((day) => (
            <div
              key={day.date}
              className="min-w-[88px] rounded-md border border-[#d0d5dd] px-2 py-1"
            >
              <p className="font-semibold">
                {weekdayName(day.date).slice(0, 3)} {shortDate(day.date)}
              </p>
              <p className="text-[10px] text-[#475467]">
                {plural(new Set(day.rows.map((r) => r.order.id)).size, 'OP', 'OPs')} ·{' '}
                {hours(day.used_seconds)}
              </p>
            </div>
          ))}
          {pending.map((section) => (
            <div
              key={section.kind + section.date}
              className={cn(
                'min-w-[88px] rounded-md border px-2 py-1',
                section.kind === 'late'
                  ? 'border-[#fda29b] bg-[#fef3f2] text-[#b42318]'
                  : 'border-[#d0d5dd] bg-[#f2f4f7]',
              )}
            >
              <p className="font-semibold">
                {section.kind === 'late'
                  ? `Atrasada ${shortDate(section.date)}`
                  : 'Para reorganizar'}
              </p>
              <p className="text-[10px]">{plural(section.rows.length, 'OP', 'OPs')} sem dia</p>
            </div>
          ))}
        </nav>
      )}

      {sections.length === 0 && (
        <p className="rounded-md border border-dashed border-[#d0d5dd] p-6 text-center text-[#475467]">
          Nenhuma OP com saldo nesta máquina.
        </p>
      )}

      {sections.map((section) => (
        <DayBlock
          key={`${section.kind}-${section.date}`}
          section={section}
          machineName={machineName}
          capacitySeconds={capacitySeconds}
          referenceDate={referenceDate}
        />
      ))}

      <Legend />
    </article>
  )
}

function Legend() {
  return (
    <footer className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-[#d0d5dd] pt-2 text-[10px] text-[#475467]">
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-3 w-1 rounded-sm bg-[#d92d20]" />
        Sai depois da data de entrega do ERP
      </span>
      <span>
        <b>Peças no dia</b>: o que fazer naquele dia (&quot;continua&quot; = segue no dia seguinte)
      </span>
      <span>
        <b>Saldo</b>: o que falta da OP inteira
      </span>
    </footer>
  )
}

interface MultiMachinePrintViewProps {
  machines: MachineSequence[]
  /** Só este dia; sem valor, todos os dias do plano e depois as OPs sem dia. */
  day?: string
}

/**
 * Folha com várias máquinas: para cada dia, o bloco de cada máquina em
 * sequência (ex.: dia 10 da Artist, da Jet e da Artist B), um dia por página.
 */
export function MultiMachinePrintView({ machines, day }: MultiMachinePrintViewProps) {
  const groups = groupSequenceByDay(machines, day)
  const referenceDate = machines[0]?.reference_date ?? ''
  const pending = day
    ? []
    : machines
        .map((machine) => ({
          machine,
          sections: machine.sections.filter((section) => section.kind !== 'day'),
        }))
        .filter((entry) => entry.sections.length > 0)

  return (
    <article className="mx-auto grid max-w-[1120px] gap-5 bg-white p-8 font-sans text-[11px] leading-snug text-[#101828] shadow-sm print:max-w-none print:p-0 print:shadow-none">
      {groups.length === 0 && pending.length === 0 && (
        <p className="rounded-md border border-dashed border-[#d0d5dd] p-6 text-center text-[#475467]">
          Nenhuma OP com saldo {day ? 'neste dia ' : ''}nas máquinas escolhidas.
        </p>
      )}

      {groups.map((group, index) => (
        <section
          key={group.date}
          className={cn('grid gap-4', index > 0 && 'print:break-before-page')}
        >
          <SheetHeader
            title={`${weekdayName(group.date)} ${formatCalendarDate(group.date)}`}
            subtitle={machines.map((machine) => machine.name).join(' · ')}
            referenceDate={referenceDate}
          />
          {group.machines.map(({ machine, section }) =>
            section ? (
              <DayBlock
                key={machine.id}
                section={section}
                machineName={machine.name}
                capacitySeconds={machine.capacity_seconds}
                referenceDate={machine.reference_date}
                lead="machine"
              />
            ) : (
              <p
                key={machine.id}
                className="rounded-md border border-dashed border-[#d0d5dd] px-3 py-2 text-[#475467]"
              >
                <b className="text-[#101828]">{machine.name}</b> · nenhuma OP programada neste dia
              </p>
            ),
          )}
        </section>
      ))}

      {pending.length > 0 && (
        <section className={cn('grid gap-4', groups.length > 0 && 'print:break-before-page')}>
          <SheetHeader
            title="Sem dia definido"
            subtitle="Atrasadas sem dia escolhido e OPs em Para reorganizar"
            referenceDate={referenceDate}
          />
          {pending.flatMap(({ machine, sections }) =>
            sections.map((section) => (
              <DayBlock
                key={`${machine.id}-${section.kind}-${section.date}`}
                section={section}
                machineName={machine.name}
                capacitySeconds={machine.capacity_seconds}
                referenceDate={machine.reference_date}
                lead="machine"
              />
            )),
          )}
        </section>
      )}

      <Legend />
    </article>
  )
}

function SheetHeader({
  title,
  subtitle,
  referenceDate,
}: {
  title: string
  subtitle: string
  referenceDate: string
}) {
  return (
    <header className="flex items-start justify-between gap-6 border-b-2 border-[#1e3a6e] pb-3">
      <div>
        <p className="text-[10px] font-semibold tracking-[0.12em] text-[#475467] uppercase">
          Sequenciamento de produção
        </p>
        <h1 className="text-2xl font-bold text-[#1e3a6e]">{title}</h1>
        <p className="text-[11px] text-[#475467]">{subtitle}</p>
      </div>
      <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 text-right text-[11px]">
        <dt className="text-[#475467]">Emitido em</dt>
        <dd className="font-semibold">{formatCalendarDate(referenceDate)}</dd>
      </dl>
    </header>
  )
}

function DayBlock({
  section,
  machineName,
  capacitySeconds,
  referenceDate,
  lead = 'day',
}: {
  section: SequencePrintSection
  machineName?: string
  capacitySeconds: number
  referenceDate: string
  /** O que vai em destaque na faixa: o dia (folha de uma máquina) ou a máquina (folha por dia). */
  lead?: 'day' | 'machine'
}) {
  const tone = TONE[section.kind]
  const orderCount = new Set(section.rows.map((row) => row.order.id)).size
  const occupancy =
    section.kind === 'day' && capacitySeconds > 0
      ? Math.round((section.used_seconds / capacitySeconds) * 100)
      : null
  /** Dia com que a entrega é comparada: o dia do plano, ou hoje para as sem dia. */
  const compareDate = section.kind === 'day' ? section.date : referenceDate
  const title =
    section.kind === 'day'
      ? `${weekdayName(section.date)} ${formatCalendarDate(section.date)}`
      : section.kind === 'late'
        ? `${tone.label} · entrega ${formatCalendarDate(section.date)}`
        : tone.label

  return (
    <section className="break-inside-avoid">
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th colSpan={11} aria-label={title} className="p-0 text-left font-normal">
              <div
                className={cn(
                  'flex items-baseline justify-between gap-4 rounded-t-md px-3 py-1.5',
                  tone.bar,
                )}
              >
                <span className="text-[15px] font-bold tracking-wide">
                  {lead === 'machine' ? (
                    machineName
                  ) : section.kind === 'day' ? (
                    <>
                      {weekdayName(section.date)}{' '}
                      <span className="tabular-nums">{formatCalendarDate(section.date)}</span>
                    </>
                  ) : section.kind === 'late' ? (
                    <>
                      {tone.label} · entrega {formatCalendarDate(section.date)}
                    </>
                  ) : (
                    tone.label
                  )}
                </span>
                <span className="text-[11px] opacity-90">
                  {lead === 'machine'
                    ? section.kind === 'day'
                      ? `${weekdayName(section.date)} ${formatCalendarDate(section.date)}`
                      : section.kind === 'late'
                        ? `${tone.label} · entrega ${formatCalendarDate(section.date)}`
                        : tone.label
                    : machineName}{' '}
                  · {plural(orderCount, 'OP', 'OPs')} · {hours(section.used_seconds)}
                  {occupancy !== null && ` (${occupancy}% do dia)`}
                </span>
              </div>
            </th>
          </tr>
          <tr className="bg-[#eef2f8] text-[10px] text-[#344054]">
            <Th className="w-7 text-center">#</Th>
            <Th>OP</Th>
            <Th>Lote</Th>
            <Th>Produto</Th>
            <Th>Componente</Th>
            <Th>Dimensões</Th>
            <Th className="text-right">Peças no dia</Th>
            <Th className="text-right">Saldo</Th>
            <Th>Entrega</Th>
            <Th className="text-right">Tempo</Th>
            <Th className="w-10 text-center">Feito</Th>
          </tr>
        </thead>
        <tbody>
          {section.rows.map((row, position) => (
            <OrderRow
              key={`${row.order.id}-${row.starts}-${row.finishes}`}
              row={row}
              position={position + 1}
              compareDate={compareDate}
            />
          ))}
        </tbody>
      </table>
    </section>
  )
}

function Th({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <th className={cn('border-b border-[#d0d5dd] px-2 py-1 text-left font-semibold', className)}>
      {children}
    </th>
  )
}

function OrderRow({
  row,
  position,
  compareDate,
}: {
  row: PlanRow
  position: number
  compareDate: string
}) {
  const { order } = row
  const daysLate = daysBetween(order.due_date, compareDate)
  const late = row.late_finish || daysLate > 0
  const cell = 'border-b border-[#eaecf0] px-2 py-1 align-top'

  return (
    <tr className={cn(late ? 'bg-[#fef3f2]' : 'even:bg-[#f9fafb]')}>
      <td
        className={cn(
          cell,
          'border-l-4 text-center text-[#667085] tabular-nums',
          late ? 'border-l-[#d92d20]' : 'border-l-transparent',
        )}
      >
        {position}
      </td>
      <td className={cn(cell, 'font-semibold tabular-nums')}>{order.number}</td>
      <td className={cn(cell, 'whitespace-nowrap tabular-nums')}>
        {order.lot}
        <span className="block text-[9px] text-[#667085]">
          prog. {shortDate(order.schedule_date)}
        </span>
      </td>
      <td className={cn(cell, 'max-w-[150px]')}>{cleanProduct(order.product)}</td>
      <td className={cn(cell, 'max-w-[220px]')}>{order.component}</td>
      <td className={cn(cell, 'whitespace-nowrap text-[#475467]')}>{order.dimensions}</td>
      <td className={cn(cell, 'text-right text-[13px] font-bold tabular-nums')}>
        {pieces(row.quantity)}
        {!row.finishes && (
          <span className="block text-[9px] font-normal text-[#475467]">continua</span>
        )}
        {!row.starts && (
          <span className="block text-[9px] font-normal text-[#475467]">continuação</span>
        )}
      </td>
      <td className={cn(cell, 'text-right text-[#475467] tabular-nums')}>
        {pieces(order.balance_qty)}
        <span className="block text-[9px]">de {pieces(order.required_qty)}</span>
      </td>
      <td className={cn(cell, 'whitespace-nowrap tabular-nums')}>
        <span className={cn(late && 'font-semibold text-[#b42318]')}>
          {formatCalendarDate(order.due_date)}
        </span>
        {daysLate > 0 && (
          <span className="block text-[9px] font-semibold text-[#b42318]">
            {plural(daysLate, 'dia', 'dias')} de atraso
          </span>
        )}
      </td>
      <td className={cn(cell, 'text-right whitespace-nowrap tabular-nums')}>
        {formatClock(row.setup_seconds + row.production_seconds)}
        {row.setup_seconds >= 60 && (
          <span className="block text-[9px] text-[#667085]">
            setup {formatClock(row.setup_seconds)}
          </span>
        )}
      </td>
      <td className={cn(cell, 'text-center')}>
        <span aria-hidden className="inline-block size-3.5 rounded-sm border border-[#98a2b3]" />
        <span className="sr-only">Para marcar à mão</span>
      </td>
    </tr>
  )
}

import { formatCalendarDate, formatNumber } from '@repo/shared/format'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { RefreshCwIcon } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { requireRole } from '@/features/auth/require-role'
import { MachineDashboardCard } from '@/features/production/components/machine-dashboard-card'
import { percent } from '@/features/production/percent'
import type { Dashboard } from '@/features/production/production-api'
import { dashboardQuery } from '@/features/production/production-queries'
import { getErrorMessage } from '@/lib/api-client'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_app/painel')({
  beforeLoad: ({ context }) => requireRole(context.auth, 'PCP'),
  staticData: { title: 'Painel' },
  component: DashboardPage,
})

const qty = (value: number) => value.toLocaleString('pt-BR')

function Overview({ data }: { data: Dashboard }) {
  const sum = (pick: (item: Dashboard['machines'][number]) => number) =>
    data.machines.reduce((total, item) => total + pick(item), 0)
  const required = sum((item) => item.week.required_qty)
  const produced = sum((item) => item.week.produced_qty)
  const late = sum((item) => item.pending.late_orders)
  const lateMachines = data.machines.filter((item) => item.pending.late_orders > 0).length
  const week = data.machines[0]?.week

  const items = [
    {
      label: week
        ? `Semana ${formatCalendarDate(week.from).slice(0, 5)} a ${formatCalendarDate(week.to).slice(0, 5)}`
        : 'Semana',
      value: `${percent(produced, required)}%`,
      detail: `${qty(produced)} de ${qty(required)} peças`,
    },
    {
      label: 'Apontado hoje',
      value: `${qty(sum((item) => item.produced_today))} pç`,
      detail: `em ${data.machines.length} máquina(s)`,
    },
    {
      label: 'Fila',
      value: `${qty(sum((item) => item.pending.orders))} OPs`,
      detail: `${qty(sum((item) => item.pending.balance_qty))} peças · ${formatNumber(sum((item) => item.week.area_m2))} m² na semana`,
    },
    {
      label: 'Atrasadas',
      value: late ? `${qty(late)} OPs` : 'Nenhuma',
      detail: late ? `em ${lateMachines} máquina(s)` : 'tudo em dia',
      alert: late > 0,
    },
  ]

  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((item) => (
        <div
          key={item.label}
          className={cn(
            'rounded-xl border bg-card px-4 py-3',
            item.alert && 'border-late-border bg-late-soft',
          )}
        >
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className={cn('text-2xl font-semibold tabular-nums', item.alert && 'text-late-fg')}>
            {item.value}
          </dd>
          <dd className="text-xs text-muted-foreground tabular-nums">{item.detail}</dd>
        </div>
      ))}
    </dl>
  )
}

function DashboardPage() {
  const dashboard = useQuery(dashboardQuery())

  return (
    <>
      <PageHeader
        title="Painel"
        description="Andamento de cada máquina: semana corrente (OPs com entrega de segunda a sexta), fila pendente e apontamentos de hoje. Atualiza a cada minuto."
        actions={
          <Button
            variant="outline"
            onClick={() => void dashboard.refetch()}
            disabled={dashboard.isFetching}
          >
            <RefreshCwIcon className={cn(dashboard.isFetching && 'animate-spin')} aria-hidden />
            Atualizar
          </Button>
        }
      />

      {dashboard.isLoading && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className="h-96 w-full" />
          ))}
        </div>
      )}

      {dashboard.isError && (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
          <p className="font-medium">Não foi possível carregar o painel</p>
          <p className="text-sm text-muted-foreground">{getErrorMessage(dashboard.error)}</p>
          <Button onClick={() => void dashboard.refetch()}>Tentar novamente</Button>
        </div>
      )}

      {dashboard.data && dashboard.data.machines.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
          <p className="font-medium">Nenhuma máquina cadastrada</p>
          <p className="max-w-md text-sm text-muted-foreground">
            Importe o Mapa de Sequenciamento em PDF do ERP para criar as máquinas e as OPs.
          </p>
          <Button asChild>
            <Link to="/importar">Importar OPs</Link>
          </Button>
        </div>
      )}

      {dashboard.data && dashboard.data.machines.length > 0 && (
        <>
          <Overview data={dashboard.data} />
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {/* Máquinas com atraso primeiro. */}
            {[...dashboard.data.machines]
              .sort(
                (a, b) =>
                  Number(b.pending.late_orders > 0) - Number(a.pending.late_orders > 0) ||
                  a.machine.name.localeCompare(b.machine.name, 'pt-BR'),
              )
              .map((item) => (
                <MachineDashboardCard key={item.machine.id} data={item} />
              ))}
          </div>
        </>
      )}
    </>
  )
}

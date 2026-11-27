import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { PrinterIcon } from 'lucide-react'
import { useEffect, useId } from 'react'
import { z } from 'zod'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { requireRole } from '@/features/auth/require-role'
import { MachineSelect } from '@/features/production/components/machine-select'
import { SequencingMapView } from '@/features/production/components/sequencing-map-view'
import { machinesQuery, mapQuery } from '@/features/production/production-queries'
import { getErrorMessage } from '@/lib/api-client'

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

function monthRange(today = new Date()) {
  const pad = (value: number) => String(value).padStart(2, '0')
  const year = today.getFullYear()
  const month = today.getMonth() + 1
  const lastDay = new Date(year, month, 0).getDate()

  return { from: `${year}-${pad(month)}-01`, to: `${year}-${pad(month)}-${pad(lastDay)}` }
}

export const Route = createFileRoute('/_app/mapa')({
  validateSearch: z.object({
    maquina: z.string().optional().catch(undefined),
    de: isoDate.optional().catch(undefined),
    ate: isoDate.optional().catch(undefined),
  }),
  beforeLoad: ({ context }) => requireRole(context.auth, 'PCP'),
  staticData: { title: 'Mapa de sequenciamento' },
  component: MapPage,
})

function MapPage() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const fromId = useId()
  const toId = useId()
  const defaults = monthRange()
  const from = search.de ?? defaults.from
  const to = search.ate ?? defaults.to
  const { data: machines } = useQuery(machinesQuery())
  const machineId = search.maquina ?? machines?.[0]?.id
  const validPeriod = from <= to
  const map = useQuery({
    ...mapQuery(machineId ?? '', from, to),
    enabled: Boolean(machineId) && validPeriod,
  })

  useEffect(() => {
    if (!search.maquina && machineId) {
      void navigate({ search: (prev) => ({ ...prev, maquina: machineId }), replace: true })
    }
  }, [search.maquina, machineId, navigate])

  return (
    <>
      <div data-print="hide" className="grid gap-6">
        <PageHeader
          title="Mapa de sequenciamento"
          description="Mesmo layout do mapa do ERP, com o realizado e a ordem atuais. Linhas vermelhas estão atrasadas; a coluna Atv. Anterior fica verde quando há peças para todo o saldo."
          actions={
            <Button onClick={() => window.print()} disabled={!map.data}>
              <PrinterIcon aria-hidden />
              Imprimir
            </Button>
          }
        />

        <div className="flex flex-wrap items-end gap-4">
          <MachineSelect
            value={machineId}
            onChange={(id) => void navigate({ search: (prev) => ({ ...prev, maquina: id }) })}
          />
          <div className="grid gap-1.5">
            <Label htmlFor={fromId}>Entrega de</Label>
            <Input
              id={fromId}
              type="date"
              value={from}
              onChange={(event) =>
                event.target.value &&
                void navigate({ search: (prev) => ({ ...prev, de: event.target.value }) })
              }
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={toId}>até</Label>
            <Input
              id={toId}
              type="date"
              value={to}
              onChange={(event) =>
                event.target.value &&
                void navigate({ search: (prev) => ({ ...prev, ate: event.target.value }) })
              }
            />
          </div>
        </div>

        {!validPeriod && (
          <p className="text-sm text-destructive">
            A data inicial precisa ser anterior ou igual à final.
          </p>
        )}
      </div>

      {map.isLoading && <Skeleton className="h-96 w-full" />}

      {map.isError && (
        <p className="rounded-lg border border-destructive/40 p-6 text-center text-destructive">
          {getErrorMessage(map.error)}
        </p>
      )}

      {map.data && <SequencingMapView map={map.data} />}
    </>
  )
}

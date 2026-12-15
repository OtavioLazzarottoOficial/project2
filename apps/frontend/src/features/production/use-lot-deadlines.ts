import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { lotDeadlines } from './lot-conference'
import { lotSchedulesQuery } from './lot-schedules-api'

/** Prazo da usinagem (Usi) de cada lote na conferência de lotes; chave = lote. */
export function useLotDeadlines(): Map<string, string> {
  const { data } = useQuery(lotSchedulesQuery())

  return useMemo(() => lotDeadlines(data ?? []), [data])
}

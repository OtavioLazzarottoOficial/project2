import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { api } from '@/lib/api-client'

export const dayNoteKindSchema = z.enum(['FALTA', 'SOBRA', 'OBS'])
export type DayNoteKind = z.infer<typeof dayNoteKindSchema>

export const DAY_NOTE_KINDS: Record<DayNoteKind, { label: string; tone: string }> = {
  FALTA: { label: 'Falta', tone: 'bg-late-soft text-late-fg' },
  SOBRA: { label: 'Sobra', tone: 'bg-warn-soft text-warn-fg' },
  OBS: { label: 'Observação', tone: 'bg-muted text-muted-foreground' },
}

export const dayNoteSchema = z.object({
  id: z.string(),
  machine_id: z.string(),
  date: z.string(),
  kind: dayNoteKindSchema,
  text: z.string(),
  order_ids: z.array(z.string()),
  author_id: z.string(),
  author_name: z.string(),
  created_at: z.string(),
  updated_at: z.string().nullable(),
})
export type DayNote = z.infer<typeof dayNoteSchema>

export interface DayNoteContent {
  kind: DayNoteKind
  text: string
  order_ids: string[]
}

export const dayNotesApi = {
  list: (machineId: string) =>
    api.get(`/machines/${machineId}/day-notes`, {
      schema: z.object({ notes: z.array(dayNoteSchema) }),
    }),
  create: (machineId: string, date: string, content: DayNoteContent) =>
    api.post(`/machines/${machineId}/day-notes`, { ...content, date }),
  update: (id: string, content: DayNoteContent) => api.put(`/day-notes/${id}`, content),
  remove: (id: string) => api.delete(`/day-notes/${id}`),
}

const dayNotesKey = (machineId: string) => ['day-notes', machineId] as const

/** Observações da máquina; `select` agrupa por dia. */
export const dayNotesQuery = (machineId: string) =>
  queryOptions({
    queryKey: dayNotesKey(machineId),
    queryFn: () => dayNotesApi.list(machineId),
    select: (data) => {
      const byDate = new Map<string, DayNote[]>()

      for (const note of data.notes) byDate.set(note.date, [...(byDate.get(note.date) ?? []), note])

      return byDate
    },
  })

function useInvalidateNotes(machineId: string) {
  const queryClient = useQueryClient()

  return () => queryClient.invalidateQueries({ queryKey: dayNotesKey(machineId) })
}

export function useCreateDayNote(machineId: string) {
  const invalidate = useInvalidateNotes(machineId)

  return useMutation({
    mutationFn: ({ date, ...content }: DayNoteContent & { date: string }) =>
      dayNotesApi.create(machineId, date, content),
    onSettled: invalidate,
  })
}

export function useUpdateDayNote(machineId: string) {
  const invalidate = useInvalidateNotes(machineId)

  return useMutation({
    mutationFn: ({ id, ...content }: DayNoteContent & { id: string }) =>
      dayNotesApi.update(id, content),
    onSettled: invalidate,
  })
}

export function useDeleteDayNote(machineId: string) {
  const invalidate = useInvalidateNotes(machineId)

  return useMutation({
    mutationFn: (id: string) => dayNotesApi.remove(id),
    onSettled: invalidate,
  })
}

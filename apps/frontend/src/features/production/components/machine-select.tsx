import { useQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { machinesQuery } from '../production-queries'

interface MachineSelectProps {
  value: string | undefined
  onChange: (machineId: string) => void
}

/** Escolha da máquina (centro de trabalho) cuja fila ou mapa será exibido. */
export function MachineSelect({ value, onChange }: MachineSelectProps) {
  const id = useId()
  const { data: machines = [], isLoading } = useQuery(machinesQuery())

  return (
    <div className="flex min-w-64 flex-col gap-1.5">
      <Label htmlFor={id}>Máquina</Label>
      <Select
        value={value ?? ''}
        onValueChange={onChange}
        disabled={isLoading || machines.length === 0}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue
            placeholder={
              isLoading
                ? 'Carregando…'
                : machines.length === 0
                  ? 'Nenhuma máquina — importe OPs'
                  : 'Selecione a máquina'
            }
          />
        </SelectTrigger>
        <SelectContent>
          {machines.map((machine) => (
            <SelectItem key={machine.id} value={machine.id}>
              {machine.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

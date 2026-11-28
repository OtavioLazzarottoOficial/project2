import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface PositionControlsProps {
  /** Posição atual na fila (base 1). */
  position: number
  total: number
  orderNumber: string
  disabled: boolean
  /** Nova posição desejada (base 1, já limitada a 1..total). */
  onMove: (position: number) => void
}

/** Campo de posição e setas de subir/descer (RF-006). */
export function PositionControls({
  position,
  total,
  orderNumber,
  disabled,
  onMove,
}: PositionControlsProps) {
  const move = (target: number) => onMove(Math.min(Math.max(target, 1), total))

  return (
    <div className="flex items-center gap-1">
      <PositionInput
        position={position}
        max={total}
        disabled={disabled}
        label={`Posição da OP ${orderNumber}`}
        onCommit={move}
      />
      <div className="flex flex-col">
        <Button
          variant="ghost"
          size="icon"
          className="size-5"
          disabled={position === 1 || disabled}
          onClick={() => move(position - 1)}
          aria-label={`Subir OP ${orderNumber}`}
        >
          <ArrowUpIcon />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-5"
          disabled={position === total || disabled}
          onClick={() => move(position + 1)}
          aria-label={`Descer OP ${orderNumber}`}
        >
          <ArrowDownIcon />
        </Button>
      </div>
    </div>
  )
}

function PositionInput({
  position,
  max,
  disabled,
  label,
  onCommit,
}: {
  position: number
  max: number
  disabled: boolean
  label: string
  onCommit: (position: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)

  function commit() {
    const value = Number(draft)

    setDraft(null)

    if (draft !== null && Number.isInteger(value) && value >= 1 && value !== position) {
      onCommit(value)
    }
  }

  return (
    <Input
      type="number"
      min={1}
      max={max}
      aria-label={label}
      title="Digite a nova posição e pressione Enter"
      className="h-8 w-16 tabular-nums"
      disabled={disabled}
      value={draft ?? String(position)}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.currentTarget.blur()
        }

        if (event.key === 'Escape') {
          setDraft(null)
        }
      }}
    />
  )
}

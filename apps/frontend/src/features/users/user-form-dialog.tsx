import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { TextField } from '@/components/form/text-field'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { machinesQuery } from '@/features/production/production-queries'
import { getErrorMessage } from '@/lib/api-client'
import { useSaveUser, userFormSchema, type User, type UserFormValues } from './users-api'

interface UserFormDialogProps {
  /** null = fechado; 'new' = cadastro; User = edição. */
  target: User | 'new' | null
  onClose: () => void
}

export function UserFormDialog({ target, onClose }: UserFormDialogProps) {
  if (!target) {
    return null
  }

  return (
    <UserForm
      key={target === 'new' ? 'new' : target.id}
      user={target === 'new' ? null : target}
      onClose={onClose}
    />
  )
}

function UserForm({ user, onClose }: { user: User | null; onClose: () => void }) {
  const roleId = useId()
  const machineId = useId()
  const activeId = useId()
  const { data: machines = [] } = useQuery(machinesQuery())
  const save = useSaveUser()
  const form = useForm<UserFormValues>({
    resolver: zodResolver(userFormSchema),
    defaultValues: {
      name: user?.name ?? '',
      email: user?.email ?? '',
      role: user?.role ?? 'OPERADOR',
      machine_id: user?.machine_id ?? null,
      active: user?.active ?? true,
      password: '',
      isNew: !user,
    },
  })
  const role = useWatch({ control: form.control, name: 'role' })

  function submit(values: UserFormValues) {
    save.mutate(
      { id: user?.id ?? null, values },
      {
        onSuccess: () => {
          toast.success(user ? 'Usuário atualizado.' : 'Usuário cadastrado.')
          onClose()
        },
      },
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form noValidate onSubmit={form.handleSubmit(submit)} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{user ? `Editar ${user.name}` : 'Novo usuário'}</DialogTitle>
            <DialogDescription>
              PCP importa, sequencia e imprime o mapa. Operador vê a fila da sua máquina e aponta a
              produção.
            </DialogDescription>
          </DialogHeader>

          <FieldGroup>
            <TextField control={form.control} name="name" label="Nome" />
            <TextField
              control={form.control}
              name="email"
              label="E-mail (login)"
              type="email"
              disabled={Boolean(user)}
              description={user ? 'O e-mail não pode ser alterado.' : undefined}
            />

            <Controller
              control={form.control}
              name="role"
              render={({ field }) => (
                <Field>
                  <FieldLabel htmlFor={roleId}>Papel</FieldLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id={roleId} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="OPERADOR">Operador</SelectItem>
                      <SelectItem value="PCP">PCP</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              )}
            />

            {role === 'OPERADOR' && (
              <Controller
                control={form.control}
                name="machine_id"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={machineId}>Máquina</FieldLabel>
                    <Select value={field.value ?? ''} onValueChange={field.onChange}>
                      <SelectTrigger
                        id={machineId}
                        className="w-full"
                        aria-invalid={fieldState.invalid}
                      >
                        <SelectValue
                          placeholder={machines.length ? 'Selecione' : 'Cadastre uma máquina antes'}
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
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            )}

            <TextField
              control={form.control}
              name="password"
              label={user ? 'Nova senha (opcional)' : 'Senha'}
              type="password"
              autoComplete="new-password"
              description={
                user ? 'Deixe em branco para manter a senha atual.' : 'Mínimo de 8 caracteres.'
              }
            />

            {user && (
              <Controller
                control={form.control}
                name="active"
                render={({ field }) => (
                  <Field orientation="horizontal">
                    <Switch id={activeId} checked={field.value} onCheckedChange={field.onChange} />
                    <FieldLabel htmlFor={activeId}>Ativo (pode entrar no sistema)</FieldLabel>
                  </Field>
                )}
              />
            )}
          </FieldGroup>

          {save.error && (
            <p role="alert" className="text-sm text-destructive">
              {getErrorMessage(save.error)}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? 'Salvando…' : 'Salvar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

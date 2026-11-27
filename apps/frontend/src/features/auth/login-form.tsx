import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Loader2Icon } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { TextField } from '@/components/form/text-field'
import { Button } from '@/components/ui/button'
import { FieldError, FieldGroup } from '@/components/ui/field'
import { requestAccessToken, signInSchema, type SignInInput } from '@/features/auth/auth-api'
import { getErrorMessage } from '@/lib/api-client'

interface LoginFormProps {
  onSuccess: (token: string) => void | Promise<void>
}

export function LoginForm({ onSuccess }: LoginFormProps) {
  const form = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  })

  const signIn = useMutation({
    mutationFn: requestAccessToken,
    onSuccess,
    meta: { skipErrorToast: true },
  })

  return (
    <form noValidate onSubmit={form.handleSubmit((values) => signIn.mutate(values))}>
      <FieldGroup>
        <TextField
          control={form.control}
          name="email"
          label="E-mail"
          type="email"
          autoComplete="email"
          placeholder="voce@empresa.com"
        />
        <TextField
          control={form.control}
          name="password"
          label="Senha"
          type="password"
          autoComplete="current-password"
        />
        {signIn.isError && <FieldError>{getErrorMessage(signIn.error)}</FieldError>}
        <Button type="submit" disabled={signIn.isPending} className="w-full">
          {signIn.isPending && <Loader2Icon className="animate-spin" aria-hidden />}
          {signIn.isPending ? 'Entrando…' : 'Entrar'}
        </Button>
      </FieldGroup>
    </form>
  )
}

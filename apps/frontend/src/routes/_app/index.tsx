import { createFileRoute, redirect } from '@tanstack/react-router'

/** Página inicial por papel: PCP vai ao sequenciamento; operador, à sua fila. */
export const Route = createFileRoute('/_app/')({
  beforeLoad: ({ context }) => {
    const role = context.auth.getSession()?.user.role

    throw redirect({ to: role === 'OPERADOR' ? '/fila' : '/sequenciamento', replace: true })
  },
})

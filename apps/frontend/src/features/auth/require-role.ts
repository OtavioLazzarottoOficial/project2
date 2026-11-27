import { redirect } from '@tanstack/react-router'
import type { AuthStore, UserRole } from './auth-store'

/**
 * Guarda de rota por papel. A autorização real é do backend; aqui evita
 * mostrar telas que a API recusaria, levando o usuário para a sua página inicial.
 */
export function requireRole(auth: AuthStore, role: UserRole) {
  const session = auth.getSession()

  if (session && session.user.role !== role) {
    throw redirect({ to: '/' })
  }
}

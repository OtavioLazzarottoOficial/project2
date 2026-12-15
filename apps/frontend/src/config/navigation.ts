import {
  CalendarClockIcon,
  CalendarCheck2Icon,
  CogIcon,
  FileSpreadsheetIcon,
  LayoutDashboardIcon,
  ListOrderedIcon,
  PackageIcon,
  PrinterIcon,
  TimerIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react'
import type { UserRole } from '@/features/auth/auth-store'
import type { FileRouteTypes } from '@/routeTree.gen'

export interface NavItem {
  title: string
  to: FileRouteTypes['to']
  icon: LucideIcon
  /** Papéis que veem o item. Sem valor: todos. */
  roles?: UserRole[]
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

/**
 * Itens da sidebar. Ao criar uma página dentro de src/routes/_app, adicione-a aqui.
 * O tipo de `to` vem das rotas geradas, então um link para rota inexistente não compila.
 */
export const navigation: NavGroup[] = [
  {
    label: 'Produção',
    items: [
      { title: 'Painel', to: '/painel', icon: LayoutDashboardIcon, roles: ['PCP'] },
      { title: 'Sequenciamento', to: '/sequenciamento', icon: ListOrderedIcon, roles: ['PCP'] },
      { title: 'Minha fila', to: '/fila', icon: CalendarClockIcon, roles: ['OPERADOR'] },
      { title: 'Conferência de lotes', to: '/lotes', icon: CalendarCheck2Icon, roles: ['PCP'] },
      { title: 'Mapa de sequenciamento', to: '/mapa', icon: PrinterIcon, roles: ['PCP'] },
      { title: 'Importar OPs', to: '/importar', icon: FileSpreadsheetIcon, roles: ['PCP'] },
    ],
  },
  {
    label: 'Cadastros',
    items: [
      { title: 'Produtos', to: '/produtos', icon: PackageIcon, roles: ['PCP'] },
      { title: 'Máquinas', to: '/maquinas', icon: CogIcon, roles: ['PCP'] },
      { title: 'Banco de tempos', to: '/tempos', icon: TimerIcon, roles: ['PCP'] },
      { title: 'Usuários', to: '/usuarios', icon: UsersIcon, roles: ['PCP'] },
    ],
  },
]

export function navigationFor(role: UserRole | undefined): NavGroup[] {
  return navigation
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.roles || (role && item.roles.includes(role))),
    }))
    .filter((group) => group.items.length > 0)
}

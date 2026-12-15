import { createFileRoute } from '@tanstack/react-router'
import { requireRole } from '@/features/auth/require-role'
import { ProductEditor } from '@/features/products/components/product-editor'

export const Route = createFileRoute('/_app/produtos_/novo')({
  beforeLoad: ({ context }) => requireRole(context.auth, 'PCP'),
  staticData: { title: 'Novo produto' },
  component: () => <ProductEditor />,
})

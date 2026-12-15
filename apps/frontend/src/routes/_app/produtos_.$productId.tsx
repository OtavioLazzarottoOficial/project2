import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { Skeleton } from '@/components/ui/skeleton'
import { requireRole } from '@/features/auth/require-role'
import { ProductEditor } from '@/features/products/components/product-editor'
import { productQuery } from '@/features/products/products-api'
import { getErrorMessage } from '@/lib/api-client'

export const Route = createFileRoute('/_app/produtos_/$productId')({
  beforeLoad: ({ context }) => requireRole(context.auth, 'PCP'),
  staticData: { title: 'Editar produto' },
  component: EditProductPage,
})

function EditProductPage() {
  const { productId } = Route.useParams()
  const { data: product, isLoading, error } = useQuery(productQuery(productId))

  if (isLoading) return <Skeleton className="h-96 w-full" />

  if (error || !product) {
    return (
      <p className="rounded-lg border border-dashed p-8 text-center text-sm text-destructive">
        {error ? getErrorMessage(error) : 'Produto não encontrado.'}
      </p>
    )
  }

  return <ProductEditor key={product.id} product={product} />
}

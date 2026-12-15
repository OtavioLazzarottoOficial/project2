import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import {
  PackageIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { requireRole } from '@/features/auth/require-role'
import { machinesQuery } from '@/features/production/production-queries'
import { type Product, productsQuery, useDeleteProduct } from '@/features/products/products-api'
import { getErrorMessage } from '@/lib/api-client'

export const Route = createFileRoute('/_app/produtos')({
  beforeLoad: ({ context }) => requireRole(context.auth, 'PCP'),
  staticData: { title: 'Produtos' },
  component: ProductsPage,
})

function ProductsPage() {
  const { data: products, isLoading, error } = useQuery(productsQuery())
  const { data: machines = [] } = useQuery(machinesQuery())
  const [search, setSearch] = useState('')
  const [onlyReview, setOnlyReview] = useState(false)
  const remove = useDeleteProduct()
  const term = search.trim().toLowerCase()
  const toReview = (products ?? []).filter((product) => product.needs_review).length
  const visible = (products ?? []).filter(
    (product) =>
      (!onlyReview || product.needs_review) &&
      (!term ||
        product.code.toLowerCase().includes(term) ||
        product.name.toLowerCase().includes(term) ||
        product.components.some(
          (item) =>
            item.component_code.toLowerCase().includes(term) ||
            item.component.toLowerCase().includes(term),
        )),
  )

  function machineNames(product: Product) {
    const ids = [...new Set(product.components.map((item) => item.machine_id))]

    return ids.map((id) => machines.find((machine) => machine.id === id)?.name ?? '—')
  }

  function confirmRemove(product: Product) {
    if (!window.confirm(`Excluir o produto ${product.code} e as peças dele?`)) return

    remove.mutate(product.id, {
      onSuccess: () => toast.success(`Produto ${product.code} excluído.`),
    })
  }

  return (
    <>
      <PageHeader
        title="Produtos"
        description="Produtos e as peças que os compõem, com máquina, setup e tempo por peça. A importação do sequenciamento cadastra os produtos e peças que ainda não existem."
        actions={
          <Button asChild>
            <Link to="/produtos/novo">
              <PlusIcon aria-hidden />
              Novo produto
            </Link>
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-4">
        <div className="relative w-full sm:w-80">
          <SearchIcon
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            aria-label="Buscar produto ou peça"
            placeholder="Buscar produto ou peça"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-8"
          />
        </div>
        {toReview > 0 && (
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={onlyReview} onCheckedChange={setOnlyReview} />
            Só a conferir ({toReview})
          </label>
        )}
      </div>

      {isLoading && <Skeleton className="h-64 w-full" />}

      {error && (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-destructive">
          {getErrorMessage(error)}
        </p>
      )}

      {products && products.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
          <PackageIcon className="size-8 text-muted-foreground" aria-hidden />
          <p className="font-medium">Nenhum produto cadastrado</p>
          <p className="max-w-md text-sm text-muted-foreground">
            Importe o sequenciamento em PDF para cadastrar os produtos automaticamente, ou cadastre
            um produto com as peças, a máquina de cada uma e os tempos de setup e de peça.
          </p>
          <Button asChild>
            <Link to="/produtos/novo">Cadastrar produto</Link>
          </Button>
        </div>
      )}

      {products && products.length > 0 && (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Código</TableHead>
                <TableHead>Nome</TableHead>
                <TableHead className="text-right">Peças</TableHead>
                <TableHead>Máquinas</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="p-6 text-center text-muted-foreground">
                    Nenhum produto encontrado.
                  </TableCell>
                </TableRow>
              )}
              {visible.map((product) => (
                <TableRow key={product.id}>
                  <TableCell className="font-mono text-xs">{product.code}</TableCell>
                  <TableCell>
                    <Link
                      to="/produtos/$productId"
                      params={{ productId: product.id }}
                      className="font-medium hover:underline"
                    >
                      {product.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {product.components.length}
                  </TableCell>
                  <TableCell className="max-w-72 truncate text-xs text-muted-foreground">
                    {machineNames(product).join(', ') || '—'}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      <Badge variant={product.active ? 'default' : 'secondary'}>
                        {product.active ? 'Ativo' : 'Inativo'}
                      </Badge>
                      {product.needs_review && (
                        <Badge
                          variant="outline"
                          className="border-warn-border bg-warn-soft text-warn-fg"
                          title="Há peças sem quantidade por produto ou com aviso da importação."
                        >
                          <TriangleAlertIcon aria-hidden />A conferir
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Button size="icon" variant="ghost" className="size-8" asChild>
                      <Link
                        to="/produtos/$productId"
                        params={{ productId: product.id }}
                        aria-label={`Editar produto ${product.code}`}
                      >
                        <PencilIcon aria-hidden />
                      </Link>
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8"
                      aria-label={`Excluir produto ${product.code}`}
                      disabled={remove.isPending}
                      onClick={() => confirmRemove(product)}
                    >
                      <Trash2Icon aria-hidden />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  )
}

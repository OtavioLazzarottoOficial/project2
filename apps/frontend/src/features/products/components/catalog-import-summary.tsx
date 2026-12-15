import { Link } from '@tanstack/react-router'
import { PackageIcon } from 'lucide-react'
import type { ImportResult } from '@/features/production/production-api'

type Catalog = NonNullable<ImportResult['catalog']>

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

/** O que a importação acrescentou ao cadastro de produtos. */
export function CatalogImportSummary({ catalog }: { catalog: Catalog }) {
  const created = catalog.products_created.length
  const updated = catalog.products_updated.length

  if (catalog.components_added === 0 && catalog.skipped.length === 0) {
    return (
      <p className="mt-2 flex items-center gap-2">
        <PackageIcon className="size-4 shrink-0" aria-hidden />
        Cadastro de produtos: nada novo, todos os produtos e peças já estavam cadastrados.
      </p>
    )
  }

  return (
    <div className="mt-2 grid gap-1">
      <p className="flex items-center gap-2">
        <PackageIcon className="size-4 shrink-0" aria-hidden />
        <span>
          Cadastro de produtos: {plural(created, 'produto novo', 'produtos novos')}
          {updated > 0 &&
            `, ${plural(updated, 'produto completado', 'produtos completados')}`},{' '}
          {plural(catalog.components_added, 'peça acrescentada', 'peças acrescentadas')}.
          {catalog.components_to_review > 0 && (
            <>
              {' '}
              <span className="font-medium text-warn-fg">
                {plural(catalog.components_to_review, 'peça a conferir', 'peças a conferir')}
              </span>{' '}
              (quantidade por produto ou dados diferentes entre OPs).
            </>
          )}{' '}
          <Link to="/produtos" className="font-medium underline underline-offset-4">
            Ver produtos
          </Link>
        </span>
      </p>
      {catalog.skipped.length > 0 && (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">
            {plural(catalog.skipped.length, 'item não cadastrado', 'itens não cadastrados')}
          </summary>
          <ul className="mt-1 list-disc pl-5">
            {catalog.skipped.map((item) => (
              <li key={`${item.product}|${item.component}`}>
                {item.product}
                {item.component && ` · ${item.component}`}: {item.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

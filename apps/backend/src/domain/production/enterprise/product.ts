import { left, right, type Either } from '../../../core/either.ts';
import { Entity } from '../../../core/entities/entity.ts';
import type { UniqueEntityID } from '../../../core/entities/unique-entity-id.ts';
import type { Optional } from '../../../core/types/optional.ts';
import { InvalidProductError } from './errors/invalid-product-error.ts';
import type { ProductComponent } from './product-component.ts';

export interface ProductDetails {
  /** Código do produto (ex.: "9685A"). Único. */
  code: string;
  /** Nome do produto (ex.: "Cômoda 6 Gavetas Grain Montauk"). */
  name: string;
  active: boolean;
}

export interface ProductProps extends ProductDetails {
  components: ProductComponent[];
  created_at: Date;
  updated_at: Date | null;
}

const MAX_CODE = 40;
const MAX_NAME = 200;

function validateDetails(
  details: ProductDetails,
): Either<InvalidProductError, ProductDetails> {
  const code = details.code.trim();
  const name = details.name.trim();

  if (!code) {
    return left(new InvalidProductError('Informe o código do produto.'));
  }

  if (code.length > MAX_CODE) {
    return left(
      new InvalidProductError(
        `O código do produto pode ter até ${MAX_CODE} caracteres.`,
      ),
    );
  }

  if (!name) {
    return left(new InvalidProductError('Informe o nome do produto.'));
  }

  if (name.length > MAX_NAME) {
    return left(
      new InvalidProductError(
        `O nome do produto pode ter até ${MAX_NAME} caracteres.`,
      ),
    );
  }

  return right({ code, name, active: details.active });
}

/** A mesma peça não pode aparecer duas vezes na mesma máquina. */
function validateComponents(
  components: ProductComponent[],
): Either<InvalidProductError, null> {
  const seen = new Set<string>();

  for (const component of components) {
    const key = `${component.component_code.toLowerCase()}|${component.machine_id.toString()}`;

    if (seen.has(key)) {
      return left(
        new InvalidProductError(
          `A peça ${component.component_code} está repetida na mesma máquina.`,
        ),
      );
    }

    seen.add(key);
  }

  return right(null);
}

/**
 * Produto cadastrado pelo PCP com as peças que o compõem: base para montar
 * um sequenciamento sem depender da importação do ERP.
 */
export class Product extends Entity<ProductProps> {
  get code() {
    return this.props.code;
  }

  get name() {
    return this.props.name;
  }

  get active() {
    return this.props.active;
  }

  get components() {
    return [...this.props.components];
  }

  get created_at() {
    return new Date(this.props.created_at);
  }

  get updated_at() {
    return this.props.updated_at ? new Date(this.props.updated_at) : null;
  }

  /** Alguma peça está para conferir. */
  get needs_review() {
    return this.props.components.some((item) => item.needs_review);
  }

  /** Já tem esta peça nesta máquina (código sem diferenciar maiúsculas). */
  hasComponent(component_code: string, machine_id: UniqueEntityID) {
    const code = component_code.trim().toLowerCase();

    return this.props.components.some(
      (item) =>
        item.component_code.toLowerCase() === code &&
        item.machine_id.equals(machine_id),
    );
  }

  /** Acrescenta peças no fim da lista, sem mexer nas que já existem. */
  addComponents(
    components: ProductComponent[],
  ): Either<InvalidProductError, null> {
    const next = [...this.props.components, ...components];
    const validComponents = validateComponents(next);

    if (validComponents.isLeft()) return validComponents;

    this.props.components = next;
    this.props.updated_at = new Date();

    return right(null);
  }

  /** Peças ainda sem quantidade por produto. */
  get components_without_quantity() {
    return this.props.components.filter(
      (item) => item.quantity_per_product === null,
    );
  }

  /** Preenche a quantidade que faltava numa peça deste produto. */
  fillQuantityPerProduct(component: ProductComponent, quantity: number) {
    if (!this.props.components.includes(component)) return false;

    const filled = component.fillQuantityPerProduct(quantity);

    if (filled) this.props.updated_at = new Date();

    return filled;
  }

  /** Atualiza os dados e substitui a lista de peças. */
  update(
    details: ProductDetails,
    components: ProductComponent[],
  ): Either<InvalidProductError, null> {
    const validDetails = validateDetails(details);

    if (validDetails.isLeft()) return left(validDetails.value);

    const validComponents = validateComponents(components);

    if (validComponents.isLeft()) return validComponents;

    this.props.code = validDetails.value.code;
    this.props.name = validDetails.value.name;
    this.props.active = validDetails.value.active;
    this.props.components = [...components];
    this.props.updated_at = new Date();

    return right(null);
  }

  static create(
    props: Optional<
      ProductProps,
      'active' | 'components' | 'created_at' | 'updated_at'
    >,
    id?: UniqueEntityID,
  ): Either<InvalidProductError, Product> {
    const validDetails = validateDetails({
      code: props.code,
      name: props.name,
      active: props.active ?? true,
    });

    if (validDetails.isLeft()) return left(validDetails.value);

    const components = props.components ?? [];
    const validComponents = validateComponents(components);

    if (validComponents.isLeft()) return left(validComponents.value);

    return right(
      new Product(
        {
          ...validDetails.value,
          components: [...components],
          created_at: new Date(props.created_at ?? new Date()),
          updated_at: props.updated_at ? new Date(props.updated_at) : null,
        },
        id,
      ),
    );
  }
}

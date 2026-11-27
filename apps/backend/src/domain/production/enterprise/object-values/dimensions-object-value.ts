import { left, right, type Either } from '../../../../core/either.ts';
import { ValueObject } from '../../../../core/entities/object-value.ts';
import { InvalidDimensionsError } from '../errors/invalid-dimensions-error.ts';

interface DimensionsProps {
  length_mm: number;
  width_mm: number;
  thickness_mm: number;
}

const DIMENSIONS_PATTERN =
  /^\s*(\d+(?:[.,]\d+)?)\s*x\s*(\d+(?:[.,]\d+)?)\s*x\s*(\d+(?:[.,]\d+)?)\s*(?:mm)?\s*$/i;

/** Comprimento × largura × espessura de uma peça, em milímetros. */
export class DimensionsObjectValue extends ValueObject<DimensionsProps> {
  get length_mm() {
    return this.props.length_mm;
  }

  get width_mm() {
    return this.props.width_mm;
  }

  get thickness_mm() {
    return this.props.thickness_mm;
  }

  /** Área da face (C × L) de uma peça em m². */
  get face_area_m2() {
    return (this.props.length_mm * this.props.width_mm) / 1_000_000;
  }

  /** Volume de uma peça em m³. */
  get volume_m3() {
    return (
      (this.props.length_mm * this.props.width_mm * this.props.thickness_mm) /
      1_000_000_000
    );
  }

  toString() {
    const format = (value: number) => String(value).replace('.', ',');

    return `${format(this.props.length_mm)} x ${format(this.props.width_mm)} x ${format(this.props.thickness_mm)} mm`;
  }

  static create(
    props: DimensionsProps,
  ): Either<InvalidDimensionsError, DimensionsObjectValue> {
    const values = [props.length_mm, props.width_mm, props.thickness_mm];

    if (values.some((value) => !Number.isFinite(value) || value <= 0)) {
      return left(new InvalidDimensionsError());
    }

    return right(new DimensionsObjectValue({ ...props }));
  }

  /** Aceita o formato do ERP: "1880 x 60 x 29 mm". */
  static parse(
    text: string,
  ): Either<InvalidDimensionsError, DimensionsObjectValue> {
    const match = DIMENSIONS_PATTERN.exec(text);

    if (!match) {
      return left(new InvalidDimensionsError());
    }

    const [length, width, thickness] = match
      .slice(1, 4)
      .map((value) => Number(value.replace(',', '.')));

    return DimensionsObjectValue.create({
      length_mm: length,
      width_mm: width,
      thickness_mm: thickness,
    });
  }
}

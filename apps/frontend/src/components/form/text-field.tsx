import { useId, type ComponentProps } from 'react'
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

type TextFieldProps<TValues extends FieldValues> = {
  control: Control<TValues>
  name: FieldPath<TValues>
  label: string
  description?: string
} & Omit<ComponentProps<typeof Input>, 'name' | 'value' | 'defaultValue' | 'onChange' | 'onBlur'>

/** Campo de texto ligado ao react-hook-form, com rótulo, descrição e erro acessíveis. */
export function TextField<TValues extends FieldValues>({
  control,
  name,
  label,
  description,
  id,
  ...inputProps
}: TextFieldProps<TValues>) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const descriptionId = `${inputId}-description`

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={inputId}>{label}</FieldLabel>
          <Input
            {...inputProps}
            {...field}
            value={field.value ?? ''}
            id={inputId}
            aria-invalid={fieldState.invalid}
            aria-describedby={description ? descriptionId : undefined}
          />
          {description && <FieldDescription id={descriptionId}>{description}</FieldDescription>}
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )
}

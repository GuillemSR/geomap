import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
export type Option = { key: string; label: string; disabled?: boolean }
export function Choice({
  label,
  value,
  options,
  onChange,
  className = '',
  children,
}: {
  label: string
  value: string
  options: Option[]
  onChange: (value: string) => void
  className?: string
  children?: ReactNode
}) {
  return (
    <label className={`choice ${className}`}>
      <span aria-hidden="true">
        {children ?? options.find((item) => item.key === value)?.label ?? 'Elegir'}
      </span>
      <ChevronDown />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.key} value={o.key} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}

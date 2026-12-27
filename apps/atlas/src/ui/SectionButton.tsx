import { useEffect, useRef } from 'react'
import type { ComponentProps } from 'react'
import type { Mode } from '../lib/scene'
import { go } from '../lib/store'
import { prepareScreen } from '../screens'

type Props = Pick<ComponentProps<'button'>, 'children' | 'aria-label' | 'className' | 'title'> & {
  section: Exclude<Mode, 'atlas'>
}

// A deliberate hover or keyboard focus can load the local code before
// activation. Never start a data query or modify the scene on focus.
export function SectionButton({ section, ...props }: Props) {
  const wait = useRef<number | undefined>(undefined)
  const cancel = () => {
    window.clearTimeout(wait.current)
    wait.current = undefined
  }
  useEffect(() => cancel, [section])
  const prepare = () => {
    cancel()
    prepareScreen(section)
  }
  return (
    <button
      type="button"
      {...props}
      onFocus={prepare}
      onPointerEnter={() => {
        cancel()
        wait.current = window.setTimeout(prepare, 90)
      }}
      onPointerLeave={cancel}
      onClick={() => go(section)}
    />
  )
}

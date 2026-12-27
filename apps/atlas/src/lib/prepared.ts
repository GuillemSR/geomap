import { createElement, lazy, useState } from 'react'
import type { FunctionComponent } from 'react'

// Preloading a chunk alone does not make React.lazy synchronous. Calling
// import() again returns another promise, sometimes committing a loading
// screen for hundreds of milliseconds after the module has arrived.
export function prepared<P extends object>(read: () => Promise<{ default: FunctionComponent<P> }>) {
  let available: FunctionComponent<P> | undefined
  let pending: ReturnType<typeof read> | undefined

  function preload() {
    pending ??= read().then(
      (module) => {
        available = module.default
        return module
      },
      (error: unknown) => {
        // A failed speculative import must not consume the actual opening.
        pending = undefined
        throw error
      },
    )
    return pending
  }

  function view(failure?: FunctionComponent<P>) {
    const Deferred = lazy(() => (failure ? preload().catch(() => ({ default: failure })) : preload()))
    return function PreparedView(props: P) {
      // Retain the same type for the lifetime of a mounted chart. Replacing
      // an already mounted lazy component would lose the user's selection.
      const [Content] = useState(() => available ?? Deferred)
      return createElement(Content, props)
    }
  }

  return { preload, view }
}

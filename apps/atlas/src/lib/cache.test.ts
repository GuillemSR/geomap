import { it, expect, vi } from 'vitest'
import { TableCache } from './data'
const response = async () => ({ value: 12, size: 5 })

it('deduplica peticiones y admite reintentar sin retener rechazos', async () => {
  const cache = new TableCache(),
    load = vi.fn(response)
  const first = cache.request('a', load)
  expect(cache.request('a', load)).toBe(first)
  expect(await first).toBe(12)
  expect(load).toHaveBeenCalledTimes(1)
  await expect(
    cache.request('b', async () => {
      throw Error('daño')
    }),
  ).rejects.toThrow('daño')
  expect(await cache.request('b', load)).toBe(12)
  expect(load).toHaveBeenCalledTimes(2)
})
it('evita retener tablas frías o más grandes que el presupuesto', async () => {
  const cache = new TableCache(2, 10),
    load = vi.fn(response)
  for (const key of ['a', 'b', 'a', 'c', 'a', 'b']) await cache.request(key, load)
  expect(load).toHaveBeenCalledTimes(4)
  const huge = vi.fn(async () => ({ value: true, size: 11 }))
  await cache.request('huge', huge)
  await cache.request('huge', huge)
  expect(huge).toHaveBeenCalledTimes(2)
})
it('protege lecturas todavía en vuelo cuando expulsa la respuesta más antigua', async () => {
  const cache = new TableCache(1, 8)
  let finish!: (v: { value: string; size: number }) => void
  const pending = cache.request(
    'pending',
    () =>
      new Promise<{ value: string; size: number }>((r) => {
        finish = r
      }),
  )
  await cache.request('other', response)
  expect(cache.request('pending', response)).toBe(pending)
  finish({ value: 'ok', size: 1 })
  expect(await pending).toBe('ok')
})

it('no sacrifica una tabla útil por tareas aún pendientes o respuestas demasiado grandes', async () => {
  const pool = new TableCache(1, 8)
  const first = pool.request('small', response)
  await first
  const huge = pool.request('large', async () => ({ value: 0, size: 10 }))
  expect(pool.request('small', response)).toBe(first)
  await huge
  expect(pool.request('small', response)).toBe(first)
  let done!: (v: { value: string; size: number }) => void
  const pending = pool.request(
    'p',
    () =>
      new Promise<{ value: string; size: number }>((r) => {
        done = r
      }),
  )
  await Promise.resolve()
  expect(pool.request('small', response)).toBe(first)
  done({ value: 'ok', size: 3 })
  await pending
  expect(pool.request('small', response)).toBe(first)
})

it('solo entrega lecturas ya verificadas y consultar su valor no altera la expulsión', async () => {
  const cache = new TableCache(2, 10)
  const first = cache.request('x', async () => ({ value: 0, size: 5 }))
  expect(cache.peek('x')).toBeUndefined()
  await first
  await cache.request('y', response)
  expect(cache.peek('x')).toBe(0)
  await cache.request('z', response)
  expect(cache.peek('x')).toBeUndefined()
  expect(cache.peek('y')).toBe(12)
  await expect(
    cache.request('bad', async () => {
      throw Error('huella inválida')
    }),
  ).rejects.toThrow()
  expect(cache.peek('bad')).toBeUndefined()
  await cache.request('large', async () => ({ value: 'too large', size: 11 }))
  expect(cache.peek('large')).toBeUndefined()
  expect(cache.peek('z')).toBe(12)
})

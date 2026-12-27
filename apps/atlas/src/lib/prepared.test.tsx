import { Suspense } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { prepared } from './prepared'

type Props = { title: string }
const screen = { default: ({ title }: Props) => <h1>{title}</h1> }

describe('preparar una sección', () => {
  it('comparte una lectura y presenta el módulo resuelto sin otra espera', async () => {
    const read = vi.fn(async () => screen)
    const startup = prepared<Props>(read)
    const Ready = startup.view()
    const first = startup.preload()
    expect(startup.preload()).toBe(first)
    await first
    const markup = renderToString(
      <Suspense fallback="Esperando">
        <Ready title="Mercado" />
      </Suspense>,
    )
    expect(markup).toContain('<h1>Mercado</h1>')
    expect(markup).not.toContain('Esperando')
    expect(read).toHaveBeenCalledTimes(1)
  })
  it('permite reintentar una preparación fallida y conserva las props de cada instancia', async () => {
    const read = vi.fn(async () => screen).mockRejectedValueOnce(new Error('Sin conexión'))
    const startup = prepared<Props>(read)
    const Chart = startup.view(() => <p>Mapa no disponible</p>)
    expect(read).not.toHaveBeenCalled()
    await expect(startup.preload()).rejects.toThrow('Sin conexión')
    await startup.preload()
    expect(
      renderToString(
        <>
          <Chart title="Mapa A" />
          <Chart title="Mapa B" />
        </>,
      ),
    ).toBe('<h1>Mapa A</h1><h1>Mapa B</h1>')
    expect(read).toHaveBeenCalledTimes(2)
  })
})

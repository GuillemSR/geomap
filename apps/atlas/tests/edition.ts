import type { APIRequestContext } from '@playwright/test'
import { test, expect } from '@playwright/test'

// The public source tree can run the historical atlas alone. Exercise every
// published feature against the actual server, including the extracted ZIP.
export async function researchEdition(request: APIRequestContext, trade = false) {
  const response = await request.get('/editions/current.json')
  expect(response.ok()).toBe(true)
  const { files, revision, layer } = await response.json()
  expect(revision).toMatch(/^[a-f0-9]{12}$/)
  if (process.env.GEOMAP_REQUIRE_RESEARCH === '1') {
    expect(files['ob-catalog']).toBeTruthy()
    expect(files['ob-hs22']).toBeTruthy()
  }
  test.skip(
    layer !== 'observatory' && !files['ob-catalog'],
    'Edición base del atlas. Activa los datos con npm run data:observatory.',
  )
  expect(files['ob-catalog']).toBeTruthy()
  test.skip(
    trade && revision === 'e880838ec8a3',
    'El primer corte nacional precede a la ampliación BACI.',
  )
  if (trade) expect(files['ob-hs22']).toBeTruthy()
}

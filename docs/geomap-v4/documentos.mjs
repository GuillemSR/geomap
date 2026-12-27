// Build and exercise both self-contained research tools from the checked-in
// measurements. The browser only sees ephemeral loopback servers.
import { mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../..')
const out = resolve(root, 'test-results/documentos')
mkdirSync(out, { recursive: true })
const run = (bin, ...args) => execFileSync(bin, args, { cwd: root, stdio: 'inherit' })
const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3')
const acceptance = resolve(out, 'GeoMap-verificacion.html')
const study = resolve(out, 'GeoMap-prueba-de-uso.html')
run(process.execPath, 'docs/geomap-v4/evidencia/medir/redes.mjs')
run(python, 'docs/geomap-v4/evidencia/redes.py', '--lectura', 'test-results/mediciones/redes.json.gz')
run(process.execPath, 'docs/geomap-v4/evidencia/medir/escenarios.mjs')
run(
  python,
  'docs/geomap-v4/evidencia/escenarios.py',
  '--lectura',
  'test-results/mediciones/escenarios.jsonl.gz',
)
run(python, 'docs/geomap-v4/evidencia/comprobar.py', '--informe')
run(python, 'docs/geomap-v4/evidencia/generar.py', acceptance)
run(process.execPath, 'docs/geomap-v4/evidencia/medir/lectura.cjs', acceptance)
run(python, 'docs/geomap-v4/uso/compilar.py', study)
run(process.execPath, 'docs/geomap-v4/uso/comprobar.cjs', study)

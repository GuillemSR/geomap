const { createServer } = require('node:http')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { spawn } = require('node:child_process')
const html = readFileSync(process.env.V4_HTML || join('dist-desktop', 'GeoMap.html'))
const server = createServer((req, res) => {
  if (!['/GeoMap.html', '/'].includes(req.url.split('?')[0])) {
    res.writeHead(404)
    res.end()
    return
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': html.length })
  res.end(html)
})
server.listen(0, '127.0.0.1', () => {
  const env = { ...process.env, GEO_HTML_PORT: String(server.address().port) }
  const scripts = { '--pantallas': 'pantallas.cjs', '--recorrido': 'recorrido.cjs' }
  const script = Object.hasOwn(scripts, process.argv[2]) ? scripts[process.argv[2]] : 'access.cjs'
  env.GEO_DELIVERY = 'html'
  const task = spawn(process.execPath, [join(__dirname, script), ...process.argv.slice(3)], {
    env,
    stdio: 'inherit',
  })
  task.on('exit', (code) => {
    process.exitCode = code ?? 1
    server.close()
  })
})

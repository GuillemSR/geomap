;(() => {
  const selector = document.querySelector('#accion')
  const modos = [...document.querySelectorAll('button[data-tipo]')]
  const fmt = (n, dec = 1) =>
    n.toLocaleString('es-ES', {
      maximumFractionDigits: dec,
      minimumFractionDigits: 0,
      useGrouping: 'always',
    })
  const signo = (n, dec = 1) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n), dec)
  const escribir = (id, texto) => {
    document.getElementById(id).textContent = texto
  }
  const indicador = (serie, memoria) => {
    const orden = [...serie].sort((a, b) => a - b)
    return memoria ? (orden[7] + orden[8]) / 2 : orden[11]
  }
  function mostrar() {
    const tipo = modos.find((btn) => btn.getAttribute('aria-pressed') === 'true').dataset.tipo
    const metrica = medidas[selector.value]
    const { antes, ahora } = metrica[tipo]
    const memoria = metrica.memoria
    const unidad = memoria ? 'MiB' : 'ms'
    const prueba = memoria ? 'Mediana' : 'P75'
    const dec = memoria ? 2 : 1
    const a = indicador(antes, memoria)
    const b = indicador(ahora, memoria)
    const diferencia = b - a
    const porcentaje = a ? signo((100 * diferencia) / a) + ' %' : 'Sin base'
    const menores = ahora.filter((v, i) => v < antes[i]).length
    escribir('medida', metrica.titulo)
    escribir(
      'nota',
      metrica.lectura + ' GeoMap 4 registró un valor menor en ' + menores + ' de 16 parejas.',
    )
    escribir('unidad', unidad + ' por pareja · orden de ejecución alterno')
    const resumen = document.getElementById('resumen')
    resumen.replaceChildren()
    const dato = (etiqueta, valor, sufijo = '', clase = '') => {
      const caja = document.createElement('div')
      caja.className = clase
      const titulo = document.createElement('dt'),
        cifra = document.createElement('dd'),
        s = document.createElement('span')
      titulo.textContent = etiqueta
      cifra.textContent = valor
      s.textContent = sufijo ? ' ' + sufijo : ''
      cifra.append(s)
      caja.append(titulo, cifra)
      resumen.append(caja)
    }
    dato('Anterior · ' + prueba, fmt(a, dec), unidad)
    dato('GeoMap 4 · ' + prueba, fmt(b, dec), unidad)
    dato('Cambio', porcentaje, '', diferencia > 0 ? 'alza' : '')
    const maximo = Math.max(...antes, ...ahora)
    const escala = 10 ** Math.floor(Math.log10(Math.max(1, maximo) / 4))
    const paso = Math.ceil(maximo / 4 / escala) * escala || 1
    const eje = document.createElement('div')
    eje.className = 'eje'
    for (let i = 4; i >= 0; i--) {
      const n = document.createElement('span')
      n.textContent = fmt(paso * i, 1)
      eje.append(n)
    }
    const barras = document.createElement('div')
    barras.className = 'barras'
    const filas = document.getElementById('filas')
    filas.replaceChildren()
    escribir('nombre-tabla', metrica.titulo + ' · ' + unidad + ' · ' + (tipo === 'desk' ? 'ZIP' : 'HTML'))
    antes.forEach((v, i) => {
      const w = ahora[i]
      const numero = String(i + 1).padStart(2, '0')
      const par = document.createElement('div')
      par.className = 'par'
      const columna = (n) => {
        const col = document.createElement('i')
        col.style.setProperty('--v', (n / (paso * 4)) * 100 + '%')
        return col
      }
      const etiqueta = document.createElement('span')
      etiqueta.textContent = numero
      par.append(columna(v), columna(w), etiqueta)
      barras.append(par)
      const fila = document.createElement('tr')
      const valores = [
        numero,
        i % 2 ? 'GeoMap 4' : 'Anterior',
        fmt(v, dec),
        fmt(w, dec),
        signo(w - v, dec),
      ]
      valores.forEach((valor, j) => {
        const celda = document.createElement(j === 0 ? 'th' : 'td')
        if (!j) celda.scope = 'row'
        celda.textContent = valor
        fila.append(celda)
      })
      filas.append(fila)
    })
    document.getElementById('diagrama').replaceChildren(eje, barras)
  }
  modos.forEach((btn) =>
    btn.addEventListener('click', () => {
      modos.forEach((b) => b.setAttribute('aria-pressed', String(btn === b)))
      mostrar()
    }),
  )
  selector.addEventListener('change', mostrar)
  mostrar()
})()

;(() => {
  const year = document.getElementById('anio')
  const country = document.getElementById('zona')
  const list = document.getElementById('puntos')
  const box = list.closest('.registro')
  function refresh() {
    const rows = registros.filter(
      (r) => r.anio === year.value && (!country.value || r.pais === country.value),
    )
    const entries = rows.filter((r) => r.sentido === 'Entrada')
    const valid = entries.filter((r) => r.simulacion_anual === 'Sí')
    document.getElementById('admisibles').textContent =
      valid.length + ' de ' + entries.length + ' entradas con año completo'
    document.getElementById('tabla-coverage').textContent =
      'Cobertura en días · ' + (country.value || 'Seis países') + ' · ' + year.value
    list.replaceChildren()
    for (const row of rows) {
      const tr = document.createElement('tr')
      const head = document.createElement('th')
      head.scope = 'row'
      head.textContent = row.punto
      const code = document.createElement('small')
      code.textContent = row.pais + ' · ' + row.id_entsog
      head.append(code)
      tr.append(head)
      const cols = [
        row.sentido,
        row.dias_medidos + ' / ' + row.dias_del_anio,
        row.dias_a_cero,
        row.dias_sin_medida,
        row.dias_fuera_del_archivo,
        row.sentido === 'Salida' ? 'No aplica' : row.simulacion_anual,
      ]
      cols.forEach((value, i) => {
        const cell = document.createElement('td')
        cell.textContent = value
        if (i === 5) cell.className = value === 'Sí' ? 'apto' : value === 'No' ? 'parcial' : 'salida'
        tr.append(cell)
      })
      list.append(tr)
    }
    box.scrollTop = 0
  }
  year.addEventListener('change', refresh)
  country.addEventListener('change', refresh)
  refresh()
})()

;(() => {
  const id = (name) => document.getElementById(name)
  const tasks = JSON.parse(id('archivo-visual').textContent)
  const fields = id('tarea')
  const viewer = id('visor')
  const live = id('toma')
  const large = id('foto')
  const frame = large.parentElement
  const side = () => document.querySelectorAll('button[data-era]')
  let pair = false
  let era = 'ahora'
  let position = 0
  let trigger
  const names = { antes: 'Auditoría', ahora: 'GeoMap 4' }
  const number = () => String(position + 1).padStart(2, '0')
  function refresh(keepPoint = false) {
    const row = tasks[position]
    fields.value = String(position)
    for (const button of side()) button.setAttribute('aria-pressed', String(era === button.dataset.era))
    const label = number() + ' / ' + tasks.length + ' · ' + names[era]
    const alt = names[era] + ' · ' + row.tarea
    const picture = row['foto' + era]
    live.width = row.ancho
    live.height = row.alto
    live.src = picture
    live.alt = alt
    id('posicion').textContent = label
    id('rec-dimensiones').textContent =
      names[era] + ' · ' + row.formato + ' · ' + row.ancho + ' × ' + row.alto + ' px'
    id('tarea-titulo').textContent = row.titulo
    id('comentario').textContent = row[era]
    id('comprobar').textContent = row.comprobar
    id('lectura-tarea').textContent = number() + ' · ' + row.tarea + ' · elementos del total muestreado'
    const body = id('medidas-tarea')
    body.replaceChildren()
    for (const [label, part, total] of [
      ['Texto menor de 12 px', 'lt12', 'texts'],
      ['Texto menor de 13 px', 'lt13', 'texts'],
      ['Controles con un lado menor de 24 px', 'small', 'controls'],
    ]) {
      const tr = body.insertRow()
      const head = document.createElement('th')
      head.scope = 'row'
      head.textContent = label
      tr.append(head)
      for (const version of ['antes', 'ahora']) {
        const values = row.recuentos[version]
        tr.insertCell().textContent = values[part] + ' de ' + values[total]
      }
    }
    if (pair) {
      if (!keepPoint) frame.scrollTo(0, 0)
      large.width = row.ancho
      large.height = row.alto
      large.src = picture
      large.alt = alt
      id('foto-titulo').textContent = number() + ' · ' + row.tarea
      id('foto-pie').textContent = names[era] + ' · ' + row[era]
    }
  }
  function choose(mode) {
    era = mode
    refresh(true)
  }
  function step(delta) {
    position = (position + delta + tasks.length) % tasks.length
    refresh()
  }
  function scale(natural) {
    frame.classList.toggle('original', natural)
    id('escala').textContent = natural ? 'Ajustar' : 'Tamaño natural'
    frame.scrollTo(0, 0)
  }
  function open(source, element) {
    pair = !element
    trigger = source
    id('foto-pares').hidden = !pair
    if (pair) refresh()
    else {
      large.width = element.naturalWidth
      large.height = element.naturalHeight
      large.src = element.src
      large.alt = element.alt
      id('foto-titulo').textContent = element.closest('details').querySelector('summary').innerText
      id('foto-pie').textContent = element.closest('figure').querySelector('figcaption').innerText
    }
    viewer.showModal()
    scale(false)
  }
  fields.addEventListener('change', () => {
    position = Number(fields.value)
    refresh()
  })
  for (const button of side()) button.addEventListener('click', () => choose(button.dataset.era))
  for (const button of document.querySelectorAll('button[data-mover]'))
    button.addEventListener('click', () => step(Number(button.dataset.mover)))
  id('ampliar').addEventListener('click', (e) => open(e.currentTarget))
  for (const img of document.querySelectorAll('.pasos img')) {
    const button = document.createElement('button')
    button.type = 'button'
    button.setAttribute(
      'aria-label',
      'Ampliar · ' + img.closest('figure').querySelector('figcaption').textContent,
    )
    button.className = 'acercar'
    img.replaceWith(button)
    button.append(img)
    button.addEventListener('click', () => open(button, img))
  }
  id('cerrar-visor').addEventListener('click', () => viewer.close())
  viewer.addEventListener('close', () => {
    large.removeAttribute('src')
    pair = false
    trigger?.focus({ preventScroll: true })
  })
  const toggle = () => scale(!frame.classList.contains('original'))
  id('escala').addEventListener('click', toggle)
  large.addEventListener('click', (e) => {
    if (frame.classList.contains('original')) return toggle()
    const rect = large.getBoundingClientRect()
    const rx = (e.clientX - rect.x) / rect.width
    const ry = (e.clientY - rect.y) / rect.height
    scale(true)
    frame.scrollTo(rx * large.width - frame.clientWidth / 2, ry * large.height - frame.clientHeight / 2)
  })
  function keys(e) {
    if (e.ctrlKey || e.altKey || e.metaKey || e.target.tagName === 'SELECT' || e.isComposing) return
    if (e.target === frame && frame.classList.contains('original')) return
    const key = e.key.toLowerCase()
    if (key === 'arrowleft' || key === 'arrowright') {
      e.preventDefault()
      step(key === 'arrowleft' ? -1 : 1)
    } else if (key === 'a' || key === 'b') {
      e.preventDefault()
      choose(key === 'a' ? 'antes' : 'ahora')
    }
  }
  viewer.addEventListener('keydown', (e) => {
    if (pair) keys(e)
  })
  id('recorrido').addEventListener('keydown', keys)
  refresh()
})()

;(() => {
  const input = document.getElementById('ficheros')
  const result = document.getElementById('resultado-firma')
  const items = document.getElementById('lista-firma')
  const reset = document.getElementById('olvidar')
  const index = [...document.querySelectorAll('#inventario li')].map((row) => ({
    name: row.querySelector('b').textContent,
    size: Number(row.dataset.size),
    kind: row.dataset.type,
    hash: row.querySelector('code').textContent,
  }))
  const progress = (text) => {
    result.textContent = text
  }
  let revision = 0

  function clearList() {
    revision += 1
    items.hidden = reset.hidden = true
    items.replaceChildren()
    input.value = ''
    progress('')
  }
  reset.addEventListener('click', () => {
    clearList()
    input.focus({ preventScroll: true })
  })

  async function check(file) {
    const references = index.filter((item) => item.size === file.size)
    if (!references.length) {
      return [
        'size',
        'Tamaño sin referencia',
        file.size.toLocaleString('es-ES') + ' bytes. Comprueba que has descargado el archivo completo.',
      ]
    }
    if (!globalThis.crypto?.subtle) {
      return [
        'blocked',
        'Comprobación manual',
        'Este navegador no permite calcular la huella aquí. Compara el archivo con la lista de huellas SHA-256.',
      ]
    }
    try {
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))
      const value = Array.from(digest, (v) => v.toString(16).padStart(2, '0')).join('')
      const match = references.find((item) => item.hash === value)
      if (!match)
        return ['different', 'Contenido distinto', 'El tamaño coincide, pero la huella es diferente.']
      if (match.kind === 'provisional')
        return ['provisional', 'Copia provisional', match.name + ' · Anterior al selector de motor.']
      return ['actual', 'Copia definitiva', match.name + ' · Tamaño y huella coinciden.']
    } catch {
      return ['error', 'Lectura fallida', 'Vuelve a elegir el archivo desde tu ordenador.']
    }
  }

  input.addEventListener('change', async () => {
    const files = Array.from(input.files)
    if (!files.length) return
    clearList()
    result.dataset.single = String(files.length === 1)
    const ticket = revision
    let matches = 0,
      prior = 0
    items.hidden = reset.hidden = false
    for (const [i, file] of files.entries()) {
      progress('Comprobando ' + (i + 1) + ' de ' + files.length + ' en este equipo…')
      const [kind, title, explanation] = await check(file)
      if (ticket !== revision) return
      const row = document.createElement('li')
      row.dataset.type = kind
      const name = document.createElement('bdi')
      name.textContent = file.name
      const label = document.createElement('strong')
      label.textContent = title
      const text = document.createElement('span')
      text.textContent = explanation
      row.append(name, label, text)
      items.append(row)
      if (kind === 'actual') matches++
      if (kind === 'provisional') prior++
    }
    progress(
      files.length === 1
        ? items.querySelector('strong').textContent + '. ' + items.querySelector('span').textContent
        : 'Revisión completa · ' +
            matches +
            ' de ' +
            files.length +
            ' de la entrega definitiva · ' +
            prior +
            (prior === 1 ? ' provisional · ' : ' provisionales · ') +
            (files.length - matches - prior) +
            ' sin confirmar.',
    )
  })
})()
;(() => {
  const field = document.getElementById('buscar-dato')
  const count = document.getElementById('cuenta-datos')
  const reset = document.getElementById('limpiar-busqueda')
  const normalize = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const records = [...document.querySelectorAll('#archivos-informe a')].map((link) => ({
    link,
    text: normalize(link.querySelector('span').textContent + ' ' + link.download),
  }))
  const filter = () => {
    const words = normalize(field.value).trim().split(/\s+/).filter(Boolean)
    let visible = 0
    for (const { link, text } of records) {
      link.hidden = !words.every((part) => text.includes(part))
      if (!link.hidden) visible++
    }
    reset.disabled = !field.value
    count.textContent = visible ? visible + ' de ' + records.length : 'Sin resultados'
  }
  const clear = () => {
    field.value = ''
    field.focus({ preventScroll: true })
    filter()
  }
  field.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && field.value) {
      event.preventDefault()
      clear()
    }
  })
  field.addEventListener('input', filter)
  reset.addEventListener('click', clear)
  field.closest('.buscar-datos').hidden = false
  filter()
})()

'use strict'
// A local, anonymous record for the three tasks proposed in the desktop audit.
// Participant numbers identify positions in the counterbalanced order only.
const tasks = [
  {
    key: 'cuotas',
    label: 'Compras',
    title: 'El gas de Italia',
    prompt:
      'Italia, 2023. ¿Qué proporción del gas importado procede de Argelia según la declaración anual y según la suma de los meses? Explica cómo interpretarías la diferencia y aporta una cita que permita repetir la consulta.',
    criteria: [
      'Identifica el gas natural total, el volumen y el total importado por Italia como denominador de cada cuota.',
      'Obtiene el 41,56 % en la serie anual y el 3,96 % en la mensual. Reconoce que difieren en unos 37,59 puntos y que la diferencia requiere investigar las series.',
      'Presenta una referencia recuperable de Eurostat con el país, el socio, el período y la base de las dos series.',
    ],
    confusion: 'Confundió el GNL con el gas total, el valor con el volumen o el denominador de la cuota.',
  },
  {
    key: 'propiedad',
    label: 'Infraestructura',
    title: 'La entrada de Almería',
    prompt:
      'España, 2025. ¿Cuánto gas entró por Almería? Localiza el gasoducto asociado y sigue el vínculo de Criteria Caixa a través de Naturgy. ¿Qué puedes concluir sobre el origen del gas y el control del activo? Cita el punto de medida y la cadena societaria.',
    criteria: [
      'Identifica la entrada de ENTSOG en Almería, unos 108.663 GWh en 2025. La distingue de un saldo y del país de origen declarado.',
      'Sigue Medgaz → Naturgy → Criteria Caixa. Calcula 49 % × 26 % = 12,74 % por ese camino, sin deducir control efectivo ni propiedad del gas.',
      'Cita el punto ITP-00048 y la cadena de participación en Medgaz con el inventario de Global Energy Monitor. Distingue la fecha del inventario de la del flujo.',
    ],
    confusion:
      'Atribuyó el origen del gas o el control de la infraestructura a partir del flujo o de una participación.',
  },
  {
    key: 'corte',
    label: 'Escenarios',
    title: 'Dos respuestas en Mazara',
    prompt:
      'En el caso Gas en el Mediterráneo, compara las dos respuestas a un corte de 90 días en Mazara del Vallo. ¿Cuánto quedaría por cubrir y qué explica el cambio? Deja una referencia que otra persona pueda abrir y comprobar sin recibir tus notas personales.',
    criteria: [
      'Obtiene unos 46.642 y 38.086 GWh sin cubrir, una reducción de unos 8.556 GWh entre las dos respuestas.',
      'Identifica ahorro, uso de otras entradas y tiempo de activación. Explica que la sustitución parte de observaciones históricas y puede no estar disponible.',
      'Entrega una comparación recuperable o un informe con las hipótesis y referencias. Excluye los campos privados y revisa el contenido que sí se comparte.',
    ],
    confusion:
      'Interpretó el margen observado como capacidad garantizada o compartió contenido privado sin advertirlo.',
  },
]
const order = [
  [0, 1, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
  [1, 0, 2],
]
const edition = 'c1f112539296'
const schema = 'geomap-estudio/1'
const $ = (id) => document.getElementById(id)
const personLabel = (i) => 'P' + String(i + 1).padStart(2, '0')
const byKey = (k) => tasks.find((t) => t.key === k)
const on = (id, fn) => {
  $(id).onclick = fn
}
const parts = ['sesion', 'resultados', 'metodo']
const empty = () => ({
  ms: 0,
  cite: null,
  phase: 'pending',
  checks: [false, false, false],
  help: false,
  confusion: false,
  navigation: false,
})
const blank = () => order.map((a) => a.map(() => empty()))
let book = blank(),
  person = 0,
  step = 0,
  running = null,
  dirty = false
const current = () => book[person][step]
const question = () => tasks[order[person][step]]
const graded = (r) => r.phase === 'graded'
const passed = (r) => graded(r) && r.checks.every(Boolean) && !r.help
const answered = () => book.flat().filter(graded).length
const started = () => book.flat().some((r) => r.phase !== 'pending')
const finished = (r) => r.phase === 'review' || graded(r)
const checks = ['correcto-0', 'correcto-1', 'correcto-2']
const flags = { ayudado: 'help', confusion: 'confusion', navegacion: 'navigation' }
const limit = 7 * 24 * 60 * 60 * 1000
const elapsed = () =>
  Math.min(limit, current().ms + (running === null ? 0 : Math.round(performance.now() - running)))
const median = (list) => {
  if (!list.length) return null
  const a = [...list].sort((a, b) => a - b)
  const i = Math.floor(a.length / 2)
  return a.length % 2 ? a[i] : (a[i - 1] + a[i]) / 2
}
function duration(ms) {
  if (ms == null) return '—'
  const seconds = Math.floor(ms / 1000)
  const pad = (n) => String(n).padStart(2, '0')
  const hours = Math.floor(seconds / 3600)
  return (hours ? pad(hours) + ':' : '') + pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60)
}
function note(message, alert = false) {
  $('estado').textContent = message
  $('estado').classList.toggle('alert', alert)
}
function touch() {
  dirty = true
  note('Cambios en esta pestaña. Guarda el JSON para conservarlos.')
}
function clock() {
  $('duracion').textContent = duration(elapsed())
  $('primera').textContent = duration(current().cite)
}
function state(r) {
  if (r === current() && running !== null) return ['En curso', 'running']
  if (graded(r)) return passed(r) ? ['Correcta', 'ok'] : ['Revisar', 'check']
  if (r.phase === 'review') return ['Por evaluar', 'check']
  if (r.phase === 'paused') return ['En pausa', '']
  return ['Pendiente', '']
}
function node(tag, text, cls) {
  const el = document.createElement(tag)
  if (text != null) el.textContent = text
  if (cls) el.className = cls
  return el
}
function choose(nextPerson, nextStep) {
  if (running !== null) return
  person = nextPerson
  step = nextStep
  render()
}
function index() {
  $('personas').replaceChildren()
  book.forEach((rows, i) => {
    const b = node('button', personLabel(i))
    b.id = 'p-' + i
    b.setAttribute('aria-pressed', String(person === i))
    b.setAttribute('aria-label', personLabel(i) + ' · ' + rows.filter(graded).length + ' de 3 evaluadas')
    b.disabled = running !== null
    const d = node('span')
    d.setAttribute('aria-hidden', 'true')
    rows.forEach((r) =>
      d.append(node('i', null, graded(r) ? 'done' : r.phase === 'pending' ? '' : 'part')),
    )
    b.append(d)
    const next = rows.findIndex((r) => !graded(r))
    b.onclick = () => {
      choose(i, next < 0 ? 0 : next)
      $(b.id)?.focus()
    }
    $('personas').append(b)
  })
  $('orden').replaceChildren()
  order[person].forEach((id, i) => {
    const b = node('button')
    b.id = 't-' + i
    b.setAttribute('aria-pressed', String(step === i))
    const n = graded(book[person][i]) ? '✓' : '0' + (i + 1)
    b.append(node('span', n), document.createTextNode(tasks[id].label))
    b.disabled = running !== null
    b.onclick = () => {
      choose(person, i)
      $(b.id)?.focus()
    }
    $('orden').append(b)
  })
  $('progreso').textContent = answered() + ' de 15'
  document.querySelector('progress').value = answered()
}
function verdict() {
  const r = current()
  const n = r.checks.filter(Boolean).length
  const result = n + ' de 3 criterios' + (r.help ? ' · Con ayuda' : '')
  $('veredicto').textContent = graded(r) ? state(r)[0] + ' · ' + result : result
  $('evaluar').hidden = graded(r)
  $('siguiente').hidden = !graded(r)
  $('siguiente').textContent =
    answered() === 15
      ? 'Ver resultados →'
      : book[person].every(graded)
        ? 'Siguiente participante →'
        : 'Siguiente tarea →'
}
function render() {
  const r = current(),
    t = question()
  const active = running !== null
  const done = finished(r)
  index()
  $('identificador').textContent = personLabel(person) + '  /  Tarea 0' + (step + 1) + ' de 03'
  $('titulo').textContent = t.title
  $('pregunta').textContent = t.prompt
  const [label, style] = state(r)
  $('avance').textContent = label
  $('avance').className = 'pill ' + style
  $('guardar').disabled = active
  $('cargar').disabled = active
  $('copiar').disabled = active
  $('mostrar').disabled = active
  for (const name of ['s-resultados', 's-metodo', 'ayuda']) $(name).disabled = active
  $('cita').disabled = r.phase === 'pending' || done || (!active && r.cite == null)
  $('cita').textContent = r.cite != null ? 'Quitar marca' : 'Marcar cita'
  $('reloj').textContent = active ? 'Pausar' : r.phase === 'paused' ? 'Reanudar' : 'Iniciar'
  $('reloj').disabled = done
  $('terminar').disabled = r.phase === 'pending' || done
  $('reiniciar').disabled = active || r.phase === 'pending'
  $('instruccion').textContent = graded(r)
    ? 'Evaluación guardada en la pestaña. Puedes editarla.'
    : done
      ? 'Evalúa la respuesta antes de pasar a otra tarea.'
      : active
        ? 'Marca la primera cita. Pausa el reloj si hay una interrupción.'
        : r.phase === 'paused'
          ? 'El reloj está detenido. Puedes guardar el registro.'
          : 'Inicia el reloj cuando la persona empiece a resolver la tarea.'
  $('criterios').hidden = !done
  for (const [i, id] of checks.entries()) {
    $(id).checked = r.checks[i]
    $(id).nextElementSibling.textContent = t.criteria[i]
  }
  for (const [id, key] of Object.entries(flags)) $(id).checked = r[key]
  $('confusion').nextElementSibling.textContent = t.confusion
  verdict()
  clock()
}
function revise() {
  if (!finished(current())) return
  const r = current()
  r.checks = checks.map((id) => $(id).checked)
  for (const [id, key] of Object.entries(flags)) r[key] = $(id).checked
  r.phase = 'review'
  touch()
  render()
}
for (const id of [...checks, ...Object.keys(flags)]) $(id).onchange = revise
function pause() {
  if (running !== null) {
    current().ms = elapsed()
    running = null
  }
}
on('reloj', () => {
  if (finished(current())) return
  if (running === null) {
    current().phase = 'paused'
    running = performance.now()
  } else pause()
  touch()
  render()
})
on('cita', () => {
  if (current().cite !== null) {
    dialog(
      'Quitar la marca de cita',
      'Se conserva el tiempo de tarea. Se perderá el instante registrado para la primera cita.',
      () => {
        current().cite = null
        touch()
        render()
      },
      'Quitar marca',
    )
  } else if (running !== null) {
    current().cite = elapsed()
    touch()
    render()
  }
})
on('terminar', () => {
  if (current().phase !== 'paused') return
  pause()
  current().phase = 'review'
  touch()
  render()
  $('correcto-0').focus()
})
on('evaluar', () => {
  if (current().phase !== 'review') return
  current().phase = 'graded'
  touch()
  render()
  $('siguiente').focus()
})
on('siguiente', () => {
  if (!graded(current())) return
  for (let k = 1; k <= 15; k++) {
    const j = (person * 3 + step + k) % 15
    const i = Math.floor(j / 3)
    if (!graded(book[i][j % 3])) {
      choose(i, j % 3)
      $('t-' + step).focus()
      return
    }
  }
  show('resultados')
})
on('reiniciar', () =>
  dialog(
    'Reiniciar la tarea',
    'Se perderán los tiempos y la evaluación de esta tarea de ' +
      personLabel(person) +
      '. El resto de sesiones se conservará.',
    () => {
      book[person][step] = empty()
      touch()
      render()
      $('reloj').focus()
    },
    'Reiniciar',
  ),
)
on('borrar', () =>
  dialog(
    'Vaciar el registro',
    'Se eliminarán de esta pestaña todas las tareas. Conserva antes una copia JSON si quieres recuperar los resultados.',
    () => {
      book = blank()
      person = step = 0
      dirty = false
      note('Registro vacío.')
      show('sesion')
    },
    'Vaciar registro',
  ),
)
on('mostrar', () => dialog(question().title, question().prompt))
on('copiar', async () => {
  const q = question()
  try {
    await navigator.clipboard.writeText(q.prompt)
    note('Enunciado copiado, sin criterios de evaluación.')
  } catch {
    dialog('Selecciona el enunciado para copiarlo', q.prompt)
  }
})
function dialog(title, text, fn, confirm) {
  $('d-titulo').textContent = title
  $('d-texto').textContent = text
  $('aceptar').hidden = !fn
  $('aceptar').textContent = confirm || 'Confirmar'
  $('cancelar').textContent = fn ? 'Cancelar' : 'Cerrar'
  on('cancelar', () => $('dialogo').close())
  on('aceptar', () => {
    $('dialogo').close()
    fn?.()
  })
  $('dialogo').showModal()
  $('cancelar').focus()
}
setInterval(() => {
  if (running !== null) clock()
}, 400)

function rows() {
  return book.flatMap((run, i) =>
    run.map((r, j) => ({ person: personLabel(i), position: j + 1, task: tasks[order[i][j]].key, ...r })),
  )
}
function results() {
  const list = rows()
  $('resumen').replaceChildren()
  for (const t of tasks) {
    const group = list.filter((r) => r.task === t.key && graded(r))
    const scores = group.filter(passed).length
    const complete = group.length === 5
    const quoted = group.filter((r) => r.checks[2] && r.cite !== null)
    const card = node('article')
    const keys = node('dl')
    const sign = complete
      ? scores >= 4
        ? 'Objetivo alcanzado'
        : 'Revisar la tarea'
      : group.length + ' de 5 evaluaciones'
    card.append(
      node('h2', t.label),
      node('p', group.length ? scores + ' de ' + group.length + ' correctas' : 'Sin evaluar', 'result'),
      node('span', sign, 'pill ' + (complete ? (scores >= 4 ? 'ok' : 'check') : '')),
    )
    const add = (name, value) => {
      const row = node('div')
      row.append(node('dt', name), node('dd', value))
      keys.append(row)
    }
    add('Mediana de tarea', duration(median(group.map((r) => r.ms))))
    add('Mediana de cita', duration(median(quoted.map((r) => r.cite))))
    add('Citas cronometradas', quoted.length + ' de ' + group.length)
    add('Con ayuda', group.filter((r) => r.help).length)
    add('Confusiones', group.filter((r) => r.confusion).length)
    add('Problemas de navegación', group.filter((r) => r.navigation).length)
    card.append(keys)
    $('resumen').append(card)
  }
  $('filas').replaceChildren()
  for (const r of list) {
    const tr = node('tr')
    const label = node('th', r.person)
    label.scope = 'row'
    tr.append(
      label,
      node('td', r.position),
      node('td', byKey(r.task).label),
      node('td', r.phase === 'pending' ? '—' : duration(r.ms)),
      node('td', duration(r.cite)),
      node('td', graded(r) ? r.checks.filter(Boolean).length + ' de 3' : '—'),
      node('td', graded(r) ? (r.help ? 'Sí' : 'No') : '—'),
      node('td', state(r)[0], graded(r) ? (passed(r) ? 'good' : 'attention') : ''),
    )
    $('filas').append(tr)
  }
}
function show(part) {
  if (running !== null || !parts.includes(part)) return
  for (const name of parts) {
    $(name).hidden = name !== part
    if (part === name) $('s-' + name).setAttribute('aria-current', 'page')
    else $('s-' + name).removeAttribute('aria-current')
  }
  if (part === 'sesion') render()
  if (part === 'resultados') results()
  window.scrollTo(0, 0)
  $('trabajo').focus({ preventScroll: true })
}
for (const name of parts) on('s-' + name, () => show(name))
on('ayuda', () => show('metodo'))
on('volver', () => show('sesion'))

function download(contents, name, mime) {
  const a = document.createElement('a')
  const url = URL.createObjectURL(new Blob([contents], { type: mime }))
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 20000)
}
on('guardar', () => {
  if (running !== null) return
  download(
    JSON.stringify({ schema, edition, rows: rows() }, null, 2) + '\n',
    'GeoMap-registro.json',
    'application/json',
  )
  dirty = false
  note('Descarga solicitada. Comprueba el archivo JSON antes de cerrar.')
})
on('csv', () => {
  const table = [
    [
      'persona',
      'orden',
      'tarea',
      'estado',
      'tiempo_ms',
      'primera_cita_ms',
      'criterio_1',
      'criterio_2',
      'criterio_3',
      'ayuda',
      'confusion',
      'navegacion',
      'correcta',
      'edicion',
    ],
  ]
  const yes = (v) => (v ? 'sí' : 'no')
  for (const r of rows()) {
    const evaluate = (v) => (graded(r) ? yes(v) : '')
    table.push([
      r.person,
      r.position,
      r.task,
      state(r)[0],
      r.phase !== 'pending' ? r.ms : '',
      r.cite ?? '',
      ...r.checks.map(evaluate),
      evaluate(r.help),
      evaluate(r.confusion),
      evaluate(r.navigation),
      evaluate(passed(r)),
      edition,
    ])
  }
  download(
    '\ufeff' + table.map((row) => row.join(',')).join('\r\n') + '\r\n',
    'GeoMap-evaluaciones.csv',
    'text/csv;charset=utf-8',
  )
  note('CSV solicitado. Para reanudar, conserva también el JSON.')
})
function readRecord(text) {
  const raw = JSON.parse(text)
  function requireValid(condition) {
    if (!condition) throw Error('Registro incompatible')
  }
  requireValid(
    raw?.schema === schema &&
      raw?.edition === edition &&
      Array.isArray(raw.rows) &&
      raw.rows.length === 15,
  )
  const next = blank()
  const bool = (v) => typeof v === 'boolean'
  const ms = (v) => Number.isSafeInteger(v) && v >= 0 && v <= limit
  for (let i = 0; i < 15; i++) {
    const r = raw.rows[i],
      p = Math.floor(i / 3),
      j = i % 3
    requireValid(r.person === personLabel(p) && r.position === j + 1 && r.task === tasks[order[p][j]].key)
    requireValid(['pending', 'paused', 'review', 'graded'].includes(r.phase) && ms(r.ms))
    requireValid(r.cite === null || (ms(r.cite) && r.cite <= r.ms))
    requireValid(r.phase !== 'pending' || (r.ms === 0 && r.cite === null))
    requireValid(Array.isArray(r.checks) && r.checks.length === 3 && r.checks.every(bool))
    requireValid([r.help, r.confusion, r.navigation].every(bool))
    if (!finished(r)) requireValid(!r.help && !r.confusion && !r.navigation && !r.checks.some(Boolean))
    // Copy only the expected fields. No text from the file is inserted into the page.
    next[p][j] = {
      phase: r.phase,
      ms: r.ms,
      cite: r.cite,
      checks: r.checks.slice(),
      help: r.help,
      confusion: r.confusion,
      navigation: r.navigation,
    }
  }
  return next
}
on('cargar', () => $('fichero').click())
$('fichero').onchange = async (e) => {
  const file = e.target.files[0]
  if (!file) return
  e.target.value = ''
  try {
    if (file.size > 65536) throw Error('Tamaño')
    const next = readRecord(await file.text())
    if (running !== null) throw Error('En curso')
    const apply = () => {
      book = next
      const n = book.flat().findIndex((r) => !graded(r))
      const k = n > -1 ? n : 0
      person = Math.floor(k / 3)
      step = k % 3
      dirty = false
      show(n < 0 ? 'resultados' : 'sesion')
      note('Registro abierto · ' + answered() + ' de 15 evaluaciones guardadas.')
    }
    if (started())
      dialog(
        'Abrir otro registro',
        'La copia seleccionada sustituirá las 15 tareas de esta pestaña. Guarda el registro actual si quieres conservarlo.',
        apply,
        'Sustituir registro',
      )
    else apply()
  } catch {
    note(
      'No se pudo abrir. Usa un registro JSON de esta prueba con el reloj parado. Se conserva la sesión.',
      true,
    )
  }
}
window.addEventListener('beforeunload', (event) => {
  if (dirty) {
    event.preventDefault()
    event.returnValue = true
  }
})
render()

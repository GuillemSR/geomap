// Standalone reader. Keep all data in memory and make no network requests.
;(() => {
  'use strict'
  const el = (id) => document.getElementById(id)
  const {
    revision,
    vintage,
    countries,
    topics,
    flags,
    credits,
    evidence,
    audit,
    rows,
    count,
    regional,
  } = JSON.parse(el('edition').textContent)
  const lang = 'es-ES'
  const collate = new Intl.Collator(lang, {
    numeric: true,
    sensitivity: 'base',
  })
  const clean = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (char) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        })[char],
    )
  const frequency = { A: 'Anual', Q: 'Trimestral', M: 'Mensual' }
  const month = 'ene feb mar abr may jun jul ago sep oct nov dic'.split(' ')
  const date = (p) => {
    if (!p) return '—'
    const [y, part] = p.split('-')
    if (!part) return y
    return part[0] === 'Q' ? part[1] + 'T ' + y : month[+part - 1] + ' ' + y
  }
  // A quarter and an annual observation sort by the final calendar month.
  const end = (p) =>
    !p
      ? 0
      : +p.slice(0, 4) * 12 +
        (p.length === 4 ? 12 : p[5] === 'Q' ? Number(p[6]) * 3 : Number(p.slice(5)))
  const gap = (freq, a, b) => end(b) - end(a) !== { A: 12, Q: 3, M: 1 }[freq]
  const integer = new Intl.NumberFormat(lang, { useGrouping: 'always' })
  const precise = new Intl.NumberFormat(lang, {
    useGrouping: 'always',
    maximumSignificantDigits: 16,
  })
  const numbers = new Map()
  const tiny = new Intl.NumberFormat(lang, { maximumSignificantDigits: 2 })
  const fmt = (v, d = 0) => {
    if (!Number.isFinite(v)) return '—'
    if (!numbers.has(d))
      numbers.set(
        d,
        new Intl.NumberFormat(lang, {
          useGrouping: 'always',
          minimumFractionDigits: d,
          maximumFractionDigits: d,
        }),
      )
    if (v !== 0 && Math.abs(v) < 0.5 * 10 ** -d) return tiny.format(v)
    return numbers.get(d).format(v)
  }
  const compact = (v, d, limit = 9) => {
    if (!Number.isFinite(v)) return '—'
    const value = fmt(v, d)
    if (value.length <= limit) return value
    for (const [size, suffix] of [
      [1e12, ' B'],
      [1e9, ' mil M'],
      [1e6, ' M'],
      [1e3, ' mil'],
    ]) {
      if (Math.abs(v) >= size) {
        const places = Math.abs(v) >= 100 * size || suffix.length > 3 ? 0 : 1
        return fmt(v / size, places) + suffix
      }
    }
    return value
  }
  const active = {
    a: 'ESP',
    b: 'PRT',
    id: 'growth',
    group: 'common',
    sort: '',
    dir: 1,
  }
  const ids = Object.keys(countries).sort((a, b) => collate.compare(countries[a], countries[b]))
  const cut = +vintage.slice(0, 4)
  const earliest = Math.min(...rows.map((r) => +r.periods[0].slice(0, 4)))
  const years = Array.from({ length: cut - earliest + 1 }, (_, i) => cut - i)
  const territory = (iso) => countries[iso] + ' · ' + iso
  const opts = (select, list, label) =>
    list.forEach((item) => el(select).add(new Option(label(item), item)))
  for (const id of ['a', 'b']) opts(id, ids, territory)
  opts('year', years, String)
  el('topic').add(new Option('Todas las áreas', ''))
  opts('topic', Object.keys(topics), (id) => topics[id])
  const columnHeader = (iso, key) =>
    `<span class="dot ${key}" aria-hidden="true"></span><span title="${esc(countries[iso])}">${esc(iso)}</span>`
  const text = (id, value) => {
    el(id).textContent = value
  }
  const issue = new Date(vintage + 'T00:00:00Z').toLocaleDateString(lang, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
  text('scope', `${rows.length} series · ${ids.length} economías`)
  text('vintage', 'Corte · ' + issue)
  text('revision', 'GeoMap 6.0 · ' + revision)
  text(
    'methodScope',
    `Esta edición incluye ${integer.format(count)} observaciones en ${rows.length} series nacionales de ${ids.length} economías. Las ${regional} series de ámbito exclusivamente regional o local se consultan en la aplicación completa. Las publicaciones originales pueden ser anteriores al corte del ${issue}.`,
  )
  const groups = {
    common: ['En común', 'Mismo periodo'],
    a: ['', 'Territorio principal'],
    b: ['', 'Referencia'],
    disjoint: ['Sin cruce', 'Fechas distintas'],
    neither: ['Sin dato', 'En ninguno'],
  }
  for (const [key, [name, caption]] of Object.entries(groups)) {
    const btn = document.createElement('button')
    btn.id = 'group-' + key
    btn.dataset.kind = key
    btn.innerHTML = `<strong></strong><b>${name}</b><small>${caption}</small>`
    btn.addEventListener('click', () => {
      active.group = active.group === key ? '' : key
      render()
    })
    el('counts').append(btn)
  }
  const index = new Map(
    rows.map((r) => {
      const credit = credits[r.source]
      return [
        r.id,
        clean(
          [
            r.id,
            r.title,
            r.short,
            r.code,
            r.unit,
            topics[r.topic],
            credit.provider,
            credit.title,
            ...Object.values(r.codes),
            r.note,
          ].join(' '),
        ),
      ]
    }),
  )
  const value = (r, iso, i) => r.values[iso]?.[i] ?? null
  const code = (r, iso) => r.codes[iso] ?? r.code
  const marks = (r, iso, i) =>
    [...(r.marks[iso]?.[r.periods[i]] ?? '')].map((k) => flags[k] ?? k).join(' · ')
  const last = (r, iso, stop) =>
    r.values[iso]?.findLastIndex((v, i) => i <= stop && v !== null) ?? -1
  function pair(r) {
    const stop = r.periods.findLastIndex((p) => +p.slice(0, 4) <= +el('year').value)
    const left = last(r, active.a, stop),
      right = last(r, active.b, stop)
    let position = Math.min(left, right)
    while (
      position >= 0 &&
      (value(r, active.a, position) === null || value(r, active.b, position) === null)
    )
      position--
    const kind =
      position >= 0
        ? 'common'
        : left >= 0
          ? right >= 0
            ? 'disjoint'
            : 'a'
          : right >= 0
            ? 'b'
            : 'neither'
    const i = kind === 'common' ? position : kind === 'disjoint' ? -1 : Math.max(left, right)
    return { r, stop, left, right, kind, i }
  }
  let matches = [],
    shown = [],
    selected = null,
    filtered = 0
  function compute() {
    for (const [side, other] of [
      ['a', 'b'],
      ['b', 'a'],
    ]) {
      const select = el(side)
      select.value = active[side]
      for (const option of select.options) option.disabled = option.value === active[other]
      el(side === 'a' ? 'colA' : 'colB').innerHTML = columnHeader(active[side], side)
      el('group-' + side).querySelector('b').textContent = 'Solo ' + countries[active[side]]
    }
    matches = rows.map(pair)
    render()
  }
  function compare(x, y) {
    const title = collate.compare(x.r.title, y.r.title)
    if (active.sort === 'order') return title * active.dir
    if (active.sort === 'time') {
      if (x.i < 0 || y.i < 0) return x.i < 0 ? (y.i < 0 ? title : 1) : -1
      return (end(x.r.periods[x.i]) - end(y.r.periods[y.i])) * active.dir || title
    }
    // Without explicit sorting, surface comparable core indicators first.
    const priority = [
      'growth',
      'gdp-person',
      'real-person',
      'unemployment',
      'inflation',
      'debt',
      'population',
      'energy-dependence',
      'greenhouse-pc',
    ]
    const weight = (k) => (priority.includes(k) ? priority.indexOf(k) : priority.length)
    const keys = Object.keys(groups)
    return keys.indexOf(x.kind) - keys.indexOf(y.kind) || weight(x.r.id) - weight(y.r.id)
  }
  const exact = (value) => (Number.isFinite(value) ? precise.format(value) : 'Sin dato')
  function cell(r, iso, i) {
    const v = value(r, iso, i),
      note = marks(r, iso, i)
    return `<td class="${v === null ? 'empty-cell' : ''}" title="${esc([exact(v), note].filter(Boolean).join(' · '))}">${compact(v, r.digits)}${note ? '<sup aria-label="Con marcas de calidad">†</sup>' : ''}</td>`
  }
  function line({ r, i, kind }) {
    const title = esc(r.title)
    const units = esc(r.unit + ' · ' + credits[r.source].provider)
    const p = esc(kind === 'disjoint' ? 'Sin cruce' : date(r.periods[i]))
    return `<tr data-row="${esc(r.id)}"><td><button title="${title}">${title}</button><small title="${units}">${units}</small></td>${cell(r, active.a, i)}${cell(r, active.b, i)}<td>${p}</td></tr>`
  }
  function render() {
    const terms = clean(el('search').value).split(/\s+/)
    const topic = el('topic').value,
      freq = el('freq').value
    const valid = matches.filter(
      ({ r }) =>
        (!topic || r.topic === topic) &&
        (!freq || r.freq === freq) &&
        terms.every((t) => index.get(r.id).includes(t)),
    )
    filtered = valid.length
    for (const k of Object.keys(groups)) {
      const btn = el('group-' + k)
      btn.querySelector('strong').textContent = valid.filter((item) => item.kind === k).length
      btn.setAttribute('aria-pressed', String(active.group === k))
      btn.title =
        btn.querySelector('b').textContent +
        ' · ' +
        (active.group === k ? 'Volver a todas las categorías' : 'Filtrar por cobertura')
    }
    for (const k of ['order', 'time']) {
      const btn = el(k),
        on = active.sort === k
      btn.textContent =
        (k === 'order' ? 'Indicador' : 'Periodo') + (on ? (active.dir > 0 ? ' ↑' : ' ↓') : ' ↕')
      if (on)
        btn.parentElement.setAttribute('aria-sort', active.dir > 0 ? 'ascending' : 'descending')
      else btn.parentElement.removeAttribute('aria-sort')
    }
    shown = valid.filter((row) => !active.group || row.kind === active.group).sort(compare)
    el('results').innerHTML = shown.map(line).join('')
    el('empty').hidden = !!shown.length
    el('csv').disabled = el('print').disabled = !shown.length
    el('empty').querySelector('p').textContent = filtered
      ? `Hay ${filtered} resultados en otras categorías de cobertura.`
      : 'Prueba con otro tema, país o periodo.'
    text('clearEmpty', filtered ? 'Ver todas las categorías' : 'Restablecer filtros')
    text(
      'status',
      `${shown.length} de ${rows.length} series · ${active.group ? el('group-' + active.group).querySelector('b').textContent : 'Todas las categorías'}`,
    )
    text(
      'caption',
      `Hasta ${el('year').value} · Cada fila usa su último periodo disponible. † Marca de calidad en la ficha. Uso local no comercial.`,
    )
    select(shown.find((item) => item.r.id === active.id) ?? shown[0], true)
  }

  function card(r, key, i) {
    const iso = active[key]
    const v = value(r, iso, i),
      note = marks(r, iso, i)
    const digits = fmt(v, r.digits)
    return `<div class="${key}">
      <div class="leg"><i class="dot" aria-hidden="true"></i><b title="${esc(territory(iso))}">${esc(countries[iso])}</b></div>
      <div class="amount${digits.length > 12 ? ' long' : ''}" title="${esc(exact(v))}">${digits}</div>
      <div class="desc">${v === null ? 'Sin dato · ' : ''}${i < 0 ? 'Hasta ' + el('year').value : esc(date(r.periods[i]))}</div>
      ${note ? `<div class="marks">† ${esc(note)}</div>` : ''}
   </div>`
  }
  function delta(r, i) {
    const x = value(r, active.a, i),
      y = value(r, active.b, i)
    if (x === null || y === null || /moneda local|=\s*100|EE\. UU\. = 1/.test(r.unit)) return ''
    const diff = x - y
    const unit = r.change === 'pp' ? 'puntos porcentuales' : r.unit
    const amount = (diff > 0 ? '+' : '') + fmt(diff, r.digits)
    return `<div class="delta"><span>${esc(active.a)} − ${esc(active.b)}</span><strong>${esc(amount)} ${esc(unit)}</strong></div>`
  }
  const leftPad = 86,
    rightPad = 495,
    topPad = 16,
    bottomPad = 170,
    width = 510
  function plot(r, first, last, pos) {
    const series = [active.a, active.b].map((iso) => r.values[iso]?.slice(first, last + 1) ?? [])
    const valid = series.flat().filter(Number.isFinite)
    let low = Math.min(...valid),
      high = Math.max(...valid)
    if (low === high) {
      const delta = Math.abs(high) * 0.08 || 1
      low -= delta
      high += delta
    }
    const extent = high - low
    const x = (i) =>
      first === last
        ? (leftPad + rightPad) / 2
        : leftPad +
          ((rightPad - leftPad) * (end(r.periods[i]) - end(r.periods[first]))) /
            (end(r.periods[last]) - end(r.periods[first]))
    const y = (v) => bottomPad - ((bottomPad - topPad) * (v - low)) / extent
    const num = (v) => Math.round(v * 100) / 100

    const max = Math.max(Math.abs(high), Math.abs(low))
    const [scale, unit] = [
      [1e12, ' B'],
      [1e9, ' mil M'],
      [1e6, ' M'],
      [1e3, ' mil'],
    ].find(([n]) => max >= n) ?? [1, '']
    const scaled = extent / scale
    const precision = Math.min(9, Math.max(0, Math.ceil(-Math.log10(scaled / 4)) + 1))
    const labels = Array.from(
      { length: 5 },
      (_, i) => fmt((low + (extent * i) / 4) / scale, precision) + unit,
    )
    // Near-constant or very small series should still have distinguishable ticks.
    const limits = labels.some((t) => t.length > 10) || new Set(labels).size !== labels.length
    const axis = (v) =>
      limits ? v.toExponential(3).replace('.', ',') : fmt(v / scale, precision) + unit
    let drawing = ''
    for (let j = 0; j <= 4; j++) {
      const v = low + (extent * j) / 4
      const cy = num(y(v))
      const label = axis(v)
      drawing += `<path class="guide" d="M${leftPad},${cy}H${rightPad}"/><text text-anchor="end" x="${leftPad - 9}" y="${cy + 4}">${esc(label)}</text>`
    }
    if (low < 0 && high > 0)
      drawing += `<path stroke="#94aaa7" stroke-width="1" d="M${leftPad},${num(y(0))}H${rightPad}"/>`
    const n = Math.min(r.freq === 'A' ? 5 : 3, last - first)
    for (let j = 0; j <= n; j++) {
      const i = n ? Math.round(first + ((last - first) * j) / n) : first
      const anchor = i === last && n ? 'end' : i === first && n ? 'start' : 'middle'
      drawing += `<text text-anchor="${anchor}" x="${num(x(i))}" y="193">${esc(date(r.periods[i]))}</text>`
    }
    let dots = ''
    for (const side of ['b', 'a']) {
      const iso = active[side]
      const connected = (i) =>
        i > first &&
        i <= last &&
        value(r, iso, i - 1) !== null &&
        value(r, iso, i) !== null &&
        !gap(r.freq, r.periods[i - 1], r.periods[i]) &&
        !r.breaks?.includes(r.periods[i]) &&
        !r.marks[iso]?.[r.periods[i]]?.includes('b')
      let path = ''
      for (let i = first; i <= last; i++) {
        const v = value(r, iso, i)
        if (v === null) continue
        const cx = num(x(i)),
          cy = num(y(v))
        path += (connected(i) ? 'L' : 'M') + cx + ' ' + cy
        if (i === pos || (!connected(i) && !connected(i + 1))) {
          dots += `<circle class="point ${side}" cx="${cx}" cy="${cy}" r="${i === pos ? (side === 'b' ? 5.2 : 4.2) : 3}"/>`
        }
      }
      if (path) drawing += `<path class="line ${side}" d="${path}"/>`
    }
    return (
      drawing + `<path class="selected" d="M${num(x(pos))},${topPad - 6}V${bottomPad + 4}"/>` + dots
    )
  }
  function link(url, label) {
    return /^https:\/\//.test(url)
      ? `<a href="${esc(url)}" rel="noopener noreferrer" target="_blank">${esc(label)} ↗</a>`
      : esc(label)
  }
  function source(r, left, right) {
    const c = credits[r.source],
      url = r.url || c.url
    const detailCodes = [
      left >= 0 ? code(r, active.a) : null,
      right >= 0 ? code(r, active.b) : null,
    ].filter(Boolean)
    const codes = esc([...new Set(detailCodes.length ? detailCodes : [r.code])].join(' · '))
    const files = c.inputs
      .map((name) => {
        const item = evidence[name]
        return `<div class="source">${link(item.url, name)} · ${integer.format(item.bytes)} bytes<br><code>${esc(item.sha256)}</code></div>`
      })
      .join('')
    return `<div class="access"><div class="provider">${esc(c.provider)}</div><button id="history" class="txt" ${left < 0 && right < 0 ? 'disabled' : ''}>CSV de la serie ↓</button></div>
    <details>
      <summary>Fuente, código y verificaciones</summary>
      <p>${link(url, c.title)} · ${esc(c.edition)}</p><p><code>${codes}</code> · ${esc(r.id)}</p>
      ${r.origin ? `<p>${esc(r.origin)}</p>` : ''}
      <p>${esc(c.credit)}</p>
      <p>SHA-256 de la tabla completa de GeoMap</p><code>${esc(r.h)}</code>
      <p>Copias de origen de este conjunto de datos</p>${files}
    </details>
    <div class="print-only">${esc(c.title)} · ${esc(c.edition)} · ${codes}<br>${esc(c.credit)}<br>${esc(url)}</div>`
  }
  function exclusions({ r }) {
    const cut = +el('year').value
    const reasons = new Map()
    for (const item of audit) {
      if (item.id !== r.id || (item.period && +item.period.slice(0, 4) > cut)) continue
      const pair = [active.a, active.b].filter((a) => item.areas.includes(a))
      if (!pair.length) continue
      const reason = pair.join(' y ') + ' · ' + item.reason
      if (!reasons.has(reason)) reasons.set(reason, [])
      if (item.period) reasons.get(reason).push(item.period)
    }
    return [...reasons].map(
      ([reason, periods]) => esc(reason) + (periods.length ? ' ' + esc(periods.join(', ')) : ''),
    )
  }
  function detail(item) {
    const { r, kind, i, left, right } = item
    const last = Math.max(left, right)
    const present = (j) => value(r, active.a, j) !== null || value(r, active.b, j) !== null
    const first = last < 0 ? -1 : r.periods.findIndex((_, j) => present(j))
    const common = r.periods.filter(
      (_, k) => k <= last && value(r, active.a, k) !== null && value(r, active.b, k) !== null,
    )
    const compactDate = (k) => date(r.periods[k])
    const ownUnit = r.unit.includes('moneda local') && left >= 0 && right >= 0
    const notes = []
    if (kind === 'disjoint')
      notes.push(
        'No hay un periodo con dos observaciones. Recorre el histórico para consultar cada dato en su fecha.',
      )
    if (kind === 'a' || kind === 'b')
      notes.push(
        esc(
          `${countries[kind === 'a' ? active.b : active.a]} carece de observaciones para este indicador hasta ${el('year').value}.`,
        ),
      )
    if (kind === 'neither')
      notes.push('Ningún territorio de la pareja tiene datos para esta serie dentro del corte.')
    if (ownUnit)
      notes.push(
        'Cada serie está expresada en su moneda nacional. Se omite la escala conjunta porque las unidades pueden diferir.',
      )
    if (/=\s*100/.test(r.unit) && common.length)
      notes.push(
        'La base se aplica a cada territorio. Los índices muestran la evolución respecto a esa base, no diferencias de nivel entre países.',
      )
    if (i >= 0 && +el('year').value - Number(r.periods[i].slice(0, 4)) >= 4)
      notes.push(
        'El dato de la tabla tiene cuatro o más años de antigüedad respecto al cierre elegido.',
      )
    if (i >= 0 && last > i) {
      const iso = left > i ? active.a : active.b
      notes.push(
        esc(
          `Hay datos posteriores de ${countries[iso]} hasta ${compactDate(last)}. La tabla conserva el último cruce.`,
        ),
      )
    }
    const breaks = r.breaks?.filter(
      (p) => last >= 0 && end(p) > end(r.periods[first]) && end(p) <= end(r.periods[last]),
    )
    if (breaks?.length) notes.push('Ruptura de serie en ' + esc(breaks.map(date).join(', ')) + '.')
    notes.push(...exclusions(item))
    let pos = i >= 0 ? i : last
    const history = first >= 0 && last > first
    const plotLabel = `Evolución de ${r.title} en ${countries[active.a]} y ${countries[active.b]} entre ${compactDate(first)} y ${compactDate(last)}`
    const graph = history && !ownUnit
    const n = common.length
    const single = kind === 'a' || kind === 'b'
    const obs = single
      ? r.values[active[kind]].slice(first, last + 1).filter(Number.isFinite).length
      : 0
    const one = obs
      ? `${obs} ${obs === 1 ? 'observación' : 'observaciones'}${obs > 1 ? ' entre ' + compactDate(first) + ' y ' + compactDate(last) : ' en ' + compactDate(last)}.`
      : ''
    const overview = n
      ? `${n} ${n === 1 ? 'periodo común' : 'periodos comunes'}${n > 1 ? ' entre ' + date(common[0]) + ' y ' + date(common[n - 1]) : ' en ' + date(common[0])}.`
      : one
    el('detail').innerHTML =
      `<div class="series-line"><span class="tiny">${esc(topics[r.topic])} · ${frequency[r.freq]}</span><span class="tiny">${esc(r.id)}</span></div>
     <h2>${esc(r.title)}</h2>
     <div class="unit">${r.unit === '%' ? 'Porcentaje' : esc(r.unit)}${overview ? ' · ' + esc(overview) : ''}</div>
     <div class="pair" id="pair" aria-live="polite" aria-atomic="true"></div>
     ${graph ? `<svg id="chart" class="linechart" role="img" aria-label="${esc(plotLabel)}" viewBox="0 0 ${width} 205" preserveAspectRatio="none"></svg>` : ''}
     ${
       history
         ? `<div class="pager">
       <button id="prev" aria-label="Periodo anterior">‹</button>
       <input id="position" type="range" aria-label="Periodo de la ficha" min="${first}" max="${last}" step="1" value="${pos}">
       <button id="next" aria-label="Periodo siguiente">›</button>
       <button class="last" id="last">${n ? 'Último común' : 'Último dato'}</button>
     </div>`
         : ''
     }
     <div class="context"><p>${esc(r.note)}</p>${notes.map((note) => `<p class="alert">${note}</p>`).join('')}</div>
     ${source(r, left, right)}`
    text('printCaption', 'Cierre en ' + el('year').value + ' · Uso local no comercial')
    const show = (j) => {
      pos = Math.min(last, Math.max(first, j))
      el('pair').innerHTML = card(r, 'a', pos) + card(r, 'b', pos) + delta(r, pos)
      if (graph) el('chart').innerHTML = plot(r, first, last, pos)
      if (history) {
        el('position').value = pos
        el('position').setAttribute('aria-valuetext', compactDate(pos))
        el('prev').disabled = pos <= first
        el('next').disabled = pos >= last
        el('last').disabled = pos === (i >= 0 ? i : last)
      }
    }
    if (history) {
      el('position').oninput = (e) => show(+e.target.value)
      el('prev').onclick = () => show(pos - 1)
      el('next').onclick = () => show(pos + 1)
      el('last').onclick = () => show(i >= 0 ? i : last)
      if (graph)
        el('chart').onclick = (e) => {
          const bounds = el('chart').getBoundingClientRect()
          const fraction =
            (((e.clientX - bounds.left) / bounds.width) * width - leftPad) / (rightPad - leftPad)
          const target =
            end(r.periods[first]) + fraction * (end(r.periods[last]) - end(r.periods[first]))
          let best = first
          for (let j = first + 1; j <= last; j++)
            if (Math.abs(end(r.periods[j]) - target) < Math.abs(end(r.periods[best]) - target))
              best = j
          show(best)
        }
    }
    el('history').onclick = () => exportData(true)
    show(pos)
  }

  function select(item, fromFilter = false) {
    selected = item
    el('detail').scrollTop = 0
    if (!item) {
      el('detail').innerHTML =
        '<div class="empty"><strong>Selecciona una serie</strong><p>Al volver a encontrar resultados aparecerán aquí el histórico y las fuentes de cada indicador.</p></div>'
      return
    }
    active.id = item.r.id
    const body = el('results')
    const previous = body.querySelector('.active')
    if (previous) {
      previous.classList.remove('active')
      previous.querySelector('button').removeAttribute('aria-current')
    }
    const tr = body.children[shown.indexOf(item)]
    tr.classList.add('active')
    tr.querySelector('button').setAttribute('aria-current', 'true')
    if (fromFilter) {
      const scroller = body.closest('.table')
      scroller.scrollTop = Math.max(
        0,
        tr.getBoundingClientRect().top - body.getBoundingClientRect().top,
      )
    }
    detail(item)
  }
  const literal = (v) => {
    if (v === null || v === undefined) return ''
    if (typeof v === 'number') return String(v).replace('.', ',')
    const s = String(v)
    // Keep text fields textual in spreadsheet software.
    return '"' + (/^[\x00-\x20]*[=+\-@]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"'
  }
  function exportData(full) {
    if (!selected) return
    const csv = []
    const add = (...fields) => csv.push(fields.map(literal).join(';'))
    const { a, b } = active
    add(
      'id',
      'indicador',
      'área',
      'unidad',
      'frecuencia',
      'cierre',
      'cobertura',
      'periodo',
      'iso_a',
      'territorio_a',
      'valor_a',
      'marcas_a',
      'iso_b',
      'territorio_b',
      'valor_b',
      'marcas_b',
      'código_a',
      'código_b',
      'productor',
      'edición_fuente',
      'url',
      'definición',
      'crédito',
      'edición_geomap',
      'tabla_sha256',
    )
    for (const { r, kind, i, stop, left, right } of full ? [selected] : shown) {
      const c = credits[r.source]
      const write = (j) =>
        add(
          r.id,
          r.title,
          topics[r.topic],
          r.unit,
          frequency[r.freq],
          el('year').value,
          el('group-' + kind).querySelector('b').textContent,
          r.periods[j],
          a,
          countries[a],
          value(r, a, j),
          marks(r, a, j),
          b,
          countries[b],
          value(r, b, j),
          marks(r, b, j),
          left < 0 ? '' : code(r, a),
          right < 0 ? '' : code(r, b),
          c.provider,
          c.edition,
          r.url || c.url,
          r.note,
          c.credit,
          revision,
          r.h,
        )
      if (!full) write(i)
      else {
        // Retain internal holes, trim years outside the coverage of this pair.
        const begin = r.periods.findIndex(
          (_, j) => value(r, a, j) !== null || value(r, b, j) !== null,
        )
        if (begin >= 0)
          for (let j = begin; j <= Math.min(stop, Math.max(left, right)); j++) write(j)
      }
    }
    const url = URL.createObjectURL(
      new Blob(['\ufeff', csv.join('\r\n'), '\r\n'], {
        type: 'text/csv;charset=utf-8',
      }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = `GeoMap-${a}-${b}-${el('year').value}-${full ? selected.r.id : 'seleccion'}.csv`
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  function reset() {
    for (const key of ['search', 'topic', 'freq']) el(key).value = ''
    active.group = ''
    active.sort = ''
    active.id = 'growth'
    render()
  }
  el('results').onclick = (e) => {
    const tr = e.target.closest('tr')
    if (tr) select(shown[tr.sectionRowIndex])
  }
  for (const key of ['a', 'b', 'year'])
    el(key).onchange = () => {
      if (key !== 'year') active[key] = el(key).value
      compute()
    }
  el('swap').onclick = () => {
    ;[active.a, active.b] = [active.b, active.a]
    if (active.group === 'a' || active.group === 'b')
      active.group = active.group === 'a' ? 'b' : 'a'
    compute()
  }
  el('open').onclick = () => el('method').showModal()
  el('close').onclick = () => el('method').close()
  el('print').onclick = () => window.print()
  el('csv').onclick = () => exportData(false)
  el('clear').onclick = reset
  el('clearEmpty').onclick = () => {
    if (filtered) {
      active.group = ''
      render()
    } else reset()
    el('search').focus()
  }
  el('search').oninput = render
  el('topic').onchange = el('freq').onchange = render
  for (const sort of ['order', 'time'])
    el(sort).onclick = () => {
      active.dir = active.sort === sort ? -active.dir : sort === 'time' ? -1 : 1
      active.sort = sort
      render()
      el('results').closest('.table').scrollTop = 0
    }
  compute()
})()

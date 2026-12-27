import { releaseText } from '../lib/release'
import { portable } from '../lib/embedded'
import type { ReactNode } from 'react'
import { Copy, ExternalLink } from 'lucide-react'
import { useTable } from '../lib/data'
import { useAtlas } from '../lib/store'
import type { MonthlyGas } from '../lib/monthly'
import { profileCode } from '../lib/scene'
import {
  atlasEvidence,
  countryResearch,
  context,
  electricityEvidence,
  gasEvidence,
  supplierEvidence,
  monthlyEvidence,
  mineralEvidence,
  urls,
  demAttribution,
  caution,
  sceneTitle,
} from '../lib/evidence'
import type { Evidence } from '../lib/evidence'
import type { GasData, MineralData, PlantDetail } from '../lib/model'
import { number } from '../lib/model'
import { Loading } from './common'
import { useEffect, useState } from 'react'
import { links } from '../relations/references'

function SourceLink({ url, children }: { url: string; children: ReactNode }) {
  return (
    <a className="source-link" href={url} target="_blank" rel="noopener noreferrer">
      {children}
      <ExternalLink />
    </a>
  )
}
function PlantValue({ id, index }: { id: string; index: number }) {
  const data = useAtlas((s) => s.data)
  const { data: details } = useTable<Record<string, PlantDetail>>(
    data.manifest,
    'power-' + (index % data.shards),
  )
  const row = details?.[id]
  if (!row) return null
  return (
    <>
      {row[4] && (
        <div>
          <dt>commissioning_year</dt>
          <dd>{row[4]}</dd>
        </div>
      )}
      {row[1] && (
        <div>
          <dt>Proveedor en WRI</dt>
          <dd>{row[1]}</dd>
        </div>
      )}
      <div>
        <dt>Fecha de potencia</dt>
        <dd>{row[2] || 'Sin año publicado'}</dd>
      </div>
    </>
  )
}

function EvidenceItem({ item }: { item: Evidence }) {
  const [copied, mark] = useState(false)
  const [manual, show] = useState('')
  const data = useAtlas((s) => s.data)
  const scene = useAtlas((s) => s.scene)
  const entity = data.byId.get(item.facts.find(([label]) => label === 'Referencia')?.[1] ?? '')
  const description = [
    item.title,
    ...item.facts.map(([k, v]) => k + ' · ' + v),
    item.description,
    item.reference,
    item.url,
    `GeoMap · ${data.manifest.revision}`,
  ]
    .filter(Boolean)
    .join('\n')
  return (
    <section className="source-item">
      <h3>{item.title}</h3>
      <dl>
        {item.facts.map(([label, value], i) => (
          <div key={label + i}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
        {entity?.kind === 'plant' && <PlantValue id={entity.id} index={entity.index} />}
      </dl>
      <p>{item.description}</p>
      <small>{item.reference}</small>
      <div className="citation-actions">
        {item.url && <SourceLink url={item.url}>Fuente original</SourceLink>}
        {entity?.kind === 'port' && entity.evidence && (
          <SourceLink url={entity.evidence}>Autoridad portuaria</SourceLink>
        )}
        {item.url === urls.monthly && <SourceLink url={urls.monthlyArchive}>Archivo mensual</SourceLink>}
        {item.url === urls.gas && <SourceLink url={urls.archive}>Archivo de datos</SourceLink>}
        {item.url === urls.gas && context(scene).reporter === 'EUH' && (
          <SourceLink url={urls.union}>Historia de la UE</SourceLink>
        )}
        <button
          className="text-button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(sceneTitle(data, scene) + '\n' + description)
              mark(true)
            } catch {
              show(description)
            }
          }}
        >
          <Copy />
          {copied ? 'Cita copiada' : 'Copiar cita'}
        </button>
      </div>
      {manual && (
        <textarea
          value={manual}
          aria-label="Cita"
          readOnly
          className="field"
          rows={4}
          onFocus={(e) => e.target.select()}
        />
      )}
    </section>
  )
}

function StatisticsSource({ gas }: { gas: boolean }) {
  const data = useAtlas((s) => s.data)
  const scene = useAtlas((s) => s.scene)
  const {
    data: table,
    error,
    retry,
  } = useTable<GasData | MineralData>(data.manifest, gas ? 'gas' : 'minerals')
  if (error)
    return (
      <p>
        No se pudo verificar la fuente.{' '}
        <button className="link-btn" onClick={retry}>
          Reintentar
        </button>
      </p>
    )
  if (!table) return <Loading>Verificando el extracto…</Loading>
  if (scene.mode === 'compare' && scene.comparison.topic === 'suppliers')
    return (
      <>
        {supplierEvidence(table as GasData, data, scene).map((item) => (
          <EvidenceItem key={item.title} item={item} />
        ))}
      </>
    )
  return (
    <EvidenceItem
      item={
        gas
          ? gasEvidence(table as GasData, data, scene)
          : mineralEvidence(table as MineralData, data, scene)
      }
    />
  )
}

function MonthlySources() {
  const data = useAtlas((s) => s.data)
  const scene = useAtlas((s) => s.scene)
  const { data: table, error, retry } = useTable<MonthlyGas>(data.manifest, 'monthly')
  if (error)
    return (
      <p>
        No se pudo verificar el archivo mensual.{' '}
        <button className="link-btn" onClick={retry}>
          Reintentar
        </button>
      </p>
    )
  if (!table) return <Loading>Verificando el extracto…</Loading>
  return <EvidenceItem item={monthlyEvidence(data, table, scene)} />
}

function CountrySources({ code }: { code: string }) {
  const data = useAtlas((s) => s.data)
  const gas = useTable<GasData>(data.manifest, 'gas')
  const minerals = useTable<MineralData>(data.manifest, 'minerals')
  return (
    <>
      {countryResearch(data, code, gas.data, minerals.data).map((item) => (
        <EvidenceItem item={item} key={item.title} />
      ))}
      {gas.error && (
        <button className="text-button" onClick={gas.retry}>
          Reintentar carga de Eurostat
        </button>
      )}
      {minerals.error && (
        <button className="text-button" onClick={minerals.retry}>
          Reintentar carga del USGS
        </button>
      )}
    </>
  )
}

function RelationSources() {
  const r = useAtlas((s) => s.scene.relations)
  const catalogue = useAtlas((s) => s.data)
  const [items, set] = useState<Evidence[]>()
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let live = true
    import('../relations/memo')
      .then((m) => m.researchMemo(catalogue, r))
      .then((m) => {
        if (live) set(m.items)
      })
      .catch(() => {
        if (live) fail(true)
      })
    return () => {
      live = false
    }
  }, [r, catalogue, attempt])
  if (failed)
    return (
      <button
        className="text-button"
        onClick={() => {
          fail(false)
          retry(attempt + 1)
        }}
      >
        La consulta no se ha podido verificar. Reintentar
      </button>
    )
  if (!items) return <Loading>Comprobando los datos de la vista…</Loading>
  return (
    <>
      {items.map((item) => (
        <EvidenceItem key={item.title} item={item} />
      ))}
      <section className="source-item">
        {r.tab === 'trade' || r.tab === 'exposure' ? (
          <>
            <SourceLink url={links.etalab}>BACI · Licencia abierta Etalab 2.0</SourceLink>
            {items.some((item) => item.title.includes('Eurostat')) && (
              <>
                {' '}
                ·{' '}
                <SourceLink url="https://creativecommons.org/licenses/by/4.0/deed.es">
                  Eurostat · CC BY 4.0
                </SourceLink>
              </>
            )}
            {items.some((item) => item.title.includes('Asamblea General')) && (
              <p>
                El análisis de votaciones de la ONU se limita a estadísticas por pareja de Estados para
                investigación no comercial. Los recuentos se calculan sobre resoluciones adoptadas con
                voto registrado. Las resoluciones aprobadas por consenso quedan fuera.
              </p>
            )}
          </>
        ) : r.tab === 'corridor' ? (
          <>
            <SourceLink url={links.terms}>Condiciones de ENTSOG TP</SourceLink> ·{' '}
            <SourceLink url={links.corridorArchive}>Archivo de flujos físicos</SourceLink> ·{' '}
            <SourceLink url={links.gas}>Inventario de GEM · CC BY 4.0</SourceLink>
            {r.simulation && r.point !== 'LNG-00026' && (
              <>
                {' '}
                · <SourceLink url={links.stockArchive}>Archivo de existencias</SourceLink>
              </>
            )}
            <p>
              La fecha de ENTSOG corresponde a la consulta del archivo. Consulta las condiciones de cada
              proveedor antes de redistribuir o utilizar comercialmente los datos.
            </p>
          </>
        ) : r.tab === 'energy' && r.energy === 'entries' ? (
          <>
            <SourceLink url={links.terms}>Condiciones de ENTSOG TP</SourceLink>
            {' · '}
            <SourceLink url={links.bruegel}>Archivo de Bruegel</SourceLink>
            {' · '}
            <SourceLink url={links.gas}>Geometrías de GEM</SourceLink>
            {' · '}
            <SourceLink url="https://creativecommons.org/licenses/by/4.0/deed.es">
              CC BY 4.0 para GEM
            </SourceLink>
            <p>
              La fecha entre corchetes es la de consulta del archivo de Bruegel. Los ocho archivos de
              entrada y sus huellas se especifican en el extractor de GeoMap.
            </p>
          </>
        ) : (
          <SourceLink url="https://creativecommons.org/licenses/by/4.0/deed.es">CC BY 4.0</SourceLink>
        )}
        {r.tab === 'energy' && r.energy === 'grid' && (
          <>
            {' '}
            · <SourceLink url={links.feed}>Archivo de medias diarias</SourceLink>
          </>
        )}
        <p>
          GeoMap selecciona y transforma estos datos. El manifiesto de la edición identifica las fuentes y
          permite verificar la integridad de cada tabla.
        </p>
      </section>
    </>
  )
}
export function Sources() {
  const data = useAtlas((s) => s.data)
  const scene = useAtlas((s) => s.scene)
  const focus = scene.focus ? data.byId.get(scene.focus) : null
  const c = context(scene)
  const topic = scene.mode === 'atlas' ? 'atlas' : c.topic
  const atlas = topic === 'atlas' || (scene.mode === 'book' && scene.story === 0)
  const relevant =
    focus?.kind === 'plant' && [c.a, c.b].includes(focus.country) && (!c.fuel || focus.fuel === c.fuel)
      ? focus
      : undefined
  const entries =
    scene.mode === 'relations'
      ? []
      : atlas
        ? atlasEvidence(data, scene)
        : topic === 'power'
          ? electricityEvidence(data, relevant)
          : []
  const registered = data.plants.filter((p) => p.country === c.a || p.country === c.b).length
  return (
    <>
      <p className="dialog-intro">
        {sceneTitle(data, scene)} <span className="edition-id">Edición {data.manifest.revision}</span>
      </p>
      <div className="fact-note">{caution(scene)}</div>
      {scene.mode === 'compare' && topic === 'power' && (
        <p className="source-preamble">
          {number(registered)} registros disponibles para estos dos países antes de filtrar. Cada barra
          suma la potencia histórica en MW de la tecnología indicada. Los resultados incluyen islas y
          territorios no visibles en el encuadre salvo que se filtre por área.
        </p>
      )}
      {entries.map((item) => (
        <EvidenceItem key={item.title} item={item} />
      ))}
      {profileCode(scene) && <CountrySources code={profileCode(scene)} />}
      {scene.mode === 'relations' && <RelationSources />}
      {scene.mode !== 'relations' &&
        !atlas &&
        topic !== 'power' &&
        (topic === 'monthly' ? (
          <MonthlySources />
        ) : (
          <StatisticsSource gas={topic === 'gas' || topic === 'suppliers'} />
        ))}
      <details className="map-sources" open={entries.length === 0 && atlas}>
        <summary>Cartografía, licencias y método</summary>
        <p>
          La posición de los puntos es aproximada. La distancia se calcula sobre una esfera con las
          coordenadas de cada registro. Las capas tienen fechas y escalas diferentes.
        </p>
        <p>
          <SourceLink url={urls.map}>Natural Earth</SourceLink> · Dominio público. Países, ciudades, red
          viaria, ríos, isóbatas y relieve generalizado del mundo (Shaded Relief 1:50 M, 2.0.0). Los
          números de profundidad corresponden a curvas publicadas. Las guías intermedias y las líneas
          costeras de detalle se interpolan para orientar la lectura. No usar para navegación.
        </p>
        <p>
          <SourceLink url={urls.osm}>© OpenStreetMap contributors</SourceLink> · ODbL 1.0. Calles,
          edificios y topónimo de Sines. Extracto del 18/12/2026 vía ConstruPilot.{' '}
          <a href="/cartography/sines-osm.pmtiles" download>
            Descargar la base derivada
          </a>
          .
        </p>
        <p>
          <SourceLink url={urls.dgt}>Direção-Geral do Território</SourceLink> · CAOP 2025, CC BY 4.0.
          Costa del suroeste portugués generalizada por GeoMap.
        </p>
        <p>
          <SourceLink url={urls.dem}>Copernicus DEM GLO-30</SourceLink> · Relieve ibérico y curvas de
          nivel de Sines. Malla remuestreada a 100–150 m vía ConstruPilot. {demAttribution}
        </p>
        <p>
          Los datos se han seleccionado, traducido y transformado para esta edición. Los proveedores no
          avalan la interpretación de GeoMap.{' '}
          <SourceLink url="https://creativecommons.org/licenses/by/4.0/deed.es">CC BY 4.0</SourceLink>
        </p>
        <p>{releaseText}</p>
        <div className="citation-actions">
          <a href={`/editions/${data.manifest.revision}/manifest.json`} download>
            Manifiesto de datos
          </a>
          <a href="/cartography/sources.json" download>
            Fuentes cartográficas
          </a>
          {portable && (
            <a href="/licenses.md" download="GeoMap-fuentes-y-licencias.md">
              Método y licencias
            </a>
          )}
        </div>
      </details>
    </>
  )
}

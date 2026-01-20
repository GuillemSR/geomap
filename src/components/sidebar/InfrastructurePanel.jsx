/**
 * InfrastructurePanel - Toggle network layers (pipelines, shipping routes)
 */
import { useMapStore } from '../../store/useMapStore'

const NETWORK_TYPES = [
  {
    id: 'gas_pipeline',
    label: 'Gasoductos',
    icon: '🔵',
    color: '#3b82f6',
    description: 'Principales gasoductos internacionales'
  },
  {
    id: 'oil_pipeline',
    label: 'Oleoductos',
    icon: '🟠',
    color: '#f59e0b',
    description: 'Principales oleoductos de crudo'
  },
  {
    id: 'shipping_route',
    label: 'Rutas Marítimas',
    icon: '🚢',
    color: '#06b6d4',
    description: 'Principales rutas de navegación comercial'
  }
]

export default function InfrastructurePanel() {
  const { 
    enabledNetworks, 
    toggleNetwork, 
    networkData
  } = useMapStore()

  // Count features by type
  const getNetworkCount = (networkType) => {
    if (!networkData?.features) return 0
    return networkData.features.filter(f => f.properties?.networkType === networkType).length
  }

  // Toggle layer visibility on the map
  const handleToggle = (networkType) => {
    toggleNetwork(networkType)
    // Map.jsx has a useEffect that syncs layer visibility with enabledNetworks
  }

  const totalFeatures = networkData?.features?.length || 0

  return (
    <div className="infrastructure-panel" role="region" aria-label="Capas de infraestructura">
      <div className="panel-header">
        <h3 className="panel-title">Infraestructura</h3>
        <span className="panel-count" aria-label={`${totalFeatures} rutas totales`}>
          {totalFeatures} rutas
        </span>
      </div>

      <div className="network-toggles" role="group" aria-label="Tipos de red">
        {NETWORK_TYPES.map(network => {
          const isEnabled = enabledNetworks.has(network.id)
          const count = getNetworkCount(network.id)

          return (
            <div 
              key={network.id}
              className={`network-toggle-item ${isEnabled ? 'enabled' : 'disabled'}`}
              onClick={() => handleToggle(network.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  handleToggle(network.id)
                }
              }}
              role="switch"
              aria-checked={isEnabled}
              tabIndex={0}
              aria-label={`${network.label}: ${count} rutas - ${isEnabled ? 'activado' : 'desactivado'}`}
            >
              <div className="network-toggle-header">
                <div className="network-toggle-icon">
                  <span className="network-emoji" aria-hidden="true">{network.icon}</span>
                  <div 
                    className="network-line-preview"
                    style={{ 
                      backgroundColor: network.color,
                      opacity: isEnabled ? 1 : 0.35
                    }}
                    aria-hidden="true"
                  />
                </div>
                <div className="network-toggle-info">
                  <span className="network-label">{network.label}</span>
                  <span className="network-count">{count.toLocaleString()}</span>
                </div>
                <div 
                  className={`network-toggle-switch ${isEnabled ? 'on' : 'off'}`}
                  aria-hidden="true"
                >
                  <div className="toggle-knob" />
                </div>
              </div>
              <p className="network-description">{network.description}</p>
            </div>
          )
        })}
      </div>

      <div className="infrastructure-legend" aria-label="Leyenda de líneas">
        <h4 className="legend-title">Leyenda</h4>
        <div className="legend-items">
          <div className="legend-item">
            <div className="legend-line dashed" style={{ borderColor: '#3b82f6' }} aria-hidden="true" />
            <span>Gas (línea punteada)</span>
          </div>
          <div className="legend-item">
            <div className="legend-line solid" style={{ borderColor: '#f59e0b' }} aria-hidden="true" />
            <span>Petróleo (línea sólida)</span>
          </div>
          <div className="legend-item">
            <div className="legend-line thin" style={{ borderColor: '#06b6d4' }} aria-hidden="true" />
            <span>Marítima (línea fina)</span>
          </div>
        </div>
      </div>
    </div>
  )
}

import { useEffect, useState, useRef } from 'react'
import Map from './components/map/Map'
import Sidebar from './components/sidebar/Sidebar'
import LoadingOverlay from './components/common/LoadingOverlay'
import { useMapStore } from './store/useMapStore'
import { DataRegistry } from './services/data/DataRegistry'
import { FilterEngine } from './services/filtering/FilterEngine'

function App() {
  const [isLoading, setIsLoading] = useState(true)
  const [loadingMessage, setLoadingMessage] = useState('Inicializando...')
  const { setPoints, setNetworkData, applyFilters } = useMapStore()
  const initialized = useRef(false)

  useEffect(() => {
    // Prevent double initialization in React 18 StrictMode
    if (initialized.current) return
    initialized.current = true

    async function initializeApp() {
      try {
        setLoadingMessage('Cargando configuración...')
        
        // Initialize the data registry (singleton)
        const registry = DataRegistry.getInstance()
        
        // Skip if already loaded
        if (registry.isLoaded) {
          console.log('Registry already loaded, skipping...')
          const allPoints = registry.getAllPoints()
          setPoints(allPoints)
          applyFilters()
          setIsLoading(false)
          return
        }
        
        setLoadingMessage('Cargando datasets...')
        await registry.loadAllCollections()
        
        // Set countries data for FilterEngine
        FilterEngine.setCountriesData(registry.countriesData)
        
        setLoadingMessage('Procesando puntos...')
        const allPoints = registry.getAllPoints()
        
        console.log('Total points loaded:', allPoints.length)
        
        setPoints(allPoints)
        // Apply filters to get initial filtered points (respects enabledCategories)
        applyFilters()
        
        // Load network infrastructure data
        setLoadingMessage('Cargando infraestructura...')
        try {
          const networkResponse = await fetch('/data/processed/networks.json')
          if (networkResponse.ok) {
            const networkData = await networkResponse.json()
            setNetworkData(networkData)
            console.log('Network features loaded:', networkData.features?.length || 0)
          }
        } catch (err) {
          console.warn('Could not load network data:', err)
        }
        
        setLoadingMessage('¡Listo!')
        setTimeout(() => setIsLoading(false), 300)
        
      } catch (error) {
        console.error('Error initializing app:', error)
        setLoadingMessage(`Error: ${error.message}`)
      }
    }

    initializeApp()
  }, [setPoints, setNetworkData, applyFilters])

  return (
    <div className="app-container">
      {isLoading && <LoadingOverlay message={loadingMessage} />}
      <Sidebar />
      <main className="map-container">
        <Map />
      </main>
    </div>
  )
}

export default App

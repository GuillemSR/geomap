/**
 * Sidebar - Main navigation and filter container
 */
import { useState } from 'react'
import { 
  ChevronLeft, 
  ChevronRight, 
  Globe, 
  Layers,
  Network,
  Search,
  X
} from 'lucide-react'
import { useMapStore } from '../../store/useMapStore'
import GeographicFilter from './GeographicFilter'
import CategoryPanel from './CategoryPanel'
import InfrastructurePanel from './InfrastructurePanel'

export default function Sidebar() {
  const {
    sidebarOpen,
    toggleSidebar,
    activePanel,
    setActivePanel,
    searchQuery,
    setSearchQuery,
    filteredPoints,
    points
  } = useMapStore()

  return (
    <aside className={`sidebar ${sidebarOpen ? 'open' : 'collapsed'}`}>
      {/* Toggle button */}
      <button 
        className="sidebar-toggle"
        onClick={toggleSidebar}
        aria-label={sidebarOpen ? 'Cerrar sidebar' : 'Abrir sidebar'}
      >
        {sidebarOpen ? <ChevronLeft size={20} /> : <ChevronRight size={20} />}
      </button>

      {sidebarOpen && (
        <>
          {/* Header */}
          <div className="sidebar-header">
            <h1 className="sidebar-title">GeoMap Pro</h1>
            <p className="sidebar-subtitle">
              {filteredPoints.length.toLocaleString()} de {points.length.toLocaleString()} puntos
            </p>
          </div>

          {/* Search */}
          <div className="sidebar-search">
            <div className="search-input-wrapper">
              <Search size={18} className="search-icon" />
              <input
                type="text"
                className="search-input"
                placeholder="Buscar..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button 
                  className="search-clear"
                  onClick={() => setSearchQuery('')}
                >
                  <X size={16} />
                </button>
              )}
            </div>
          </div>

          {/* Panel Tabs */}
          <div className="sidebar-tabs">
            <button
              className={`sidebar-tab ${activePanel === 'geography' ? 'active' : ''}`}
              onClick={() => setActivePanel('geography')}
            >
              <Globe size={18} />
              <span>Geografía</span>
            </button>
            <button
              className={`sidebar-tab ${activePanel === 'categories' ? 'active' : ''}`}
              onClick={() => setActivePanel('categories')}
            >
              <Layers size={18} />
              <span>Categorías</span>
            </button>
            <button
              className={`sidebar-tab ${activePanel === 'infrastructure' ? 'active' : ''}`}
              onClick={() => setActivePanel('infrastructure')}
            >
              <Network size={18} />
              <span>Redes</span>
            </button>
          </div>

          {/* Panel Content */}
          <div className="sidebar-content">
            {activePanel === 'geography' && <GeographicFilter />}
            {activePanel === 'categories' && <CategoryPanel />}
            {activePanel === 'infrastructure' && <InfrastructurePanel />}
          </div>
        </>
      )}
    </aside>
  )
}

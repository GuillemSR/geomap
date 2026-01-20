/**
 * useMapStore - Zustand store for map state and filtering
 * Centralized state management with cascading filter logic
 */
import { create } from 'zustand'
import { subscribeWithSelector } from 'zustand/middleware'
import { FilterEngine } from '../services/filtering/FilterEngine'

export const useMapStore = create(
  subscribeWithSelector((set, get) => ({
    // ==================== Data State ====================
    points: [],
    filteredPoints: [],
    selectedPoint: null,
    
    // Network infrastructure data (pipelines, shipping routes)
    networkData: { type: 'FeatureCollection', features: [] },
    enabledNetworks: new Set(),

    // ==================== Map State ====================
    mapInstance: null,
    mapCenter: [0, 20],
    mapZoom: 2,
    mapBounds: null,

    // ==================== UI State ====================
    sidebarOpen: true,
    activePanel: 'geography', // 'geography' | 'categories'
    expandedCategories: ['minerals', 'energy', 'ports'],

    // ==================== Geographic Filters ====================
    geoLevel: 'continents', // 'continents' | 'regions' | 'countries' | 'blocs'
    selectedContinents: new Set(),
    selectedRegions: new Set(),
    selectedCountries: new Set(),
    selectedBlocs: new Set(),

    // ==================== Category Filters ====================
enabledCategories: new Set(),
    categoryFilters: {
      // minerals: { primaryCommodity: new Set(['Gold', 'Copper']), ... }
    },

    // ==================== Search ====================
    searchQuery: '',

    // ==================== Actions: Data ====================
    setPoints: (points) => set({ points }),
    
    setFilteredPoints: (filteredPoints) => set({ filteredPoints }),
    
    setSelectedPoint: (point) => set({ selectedPoint: point }),

    // ==================== Actions: Network Data ====================
    setNetworkData: (data) => set({ networkData: data }),
    
    toggleNetwork: (networkType) => {
      const state = get()
      const enabled = new Set(state.enabledNetworks)
      
      if (enabled.has(networkType)) {
        enabled.delete(networkType)
      } else {
        enabled.add(networkType)
      }
      
      set({ enabledNetworks: enabled })
    },

    // ==================== Actions: Map ====================
    setMapInstance: (mapInstance) => set({ mapInstance }),
    
    setMapView: (center, zoom) => set({ mapCenter: center, mapZoom: zoom }),
    
    setMapBounds: (bounds) => set({ mapBounds: bounds }),

    flyTo: (coordinates, zoom = 10) => {
      const map = get().mapInstance
      if (map) {
        map.flyTo({
          center: coordinates,
          zoom: zoom,
          duration: 1500
        })
      }
    },

    // ==================== Actions: UI ====================
    toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
    
    setActivePanel: (panel) => set({ activePanel: panel }),
    
    toggleCategoryExpanded: (categoryId) => set((state) => {
      const expanded = new Set(state.expandedCategories)
      if (expanded.has(categoryId)) {
        expanded.delete(categoryId)
      } else {
        expanded.add(categoryId)
      }
      return { expandedCategories: Array.from(expanded) }
    }),

    // ==================== Actions: Geographic Filters ====================
    setGeoLevel: (level) => set({ geoLevel: level }),

    toggleContinent: (continentId) => {
      const state = get()
      const selected = new Set(state.selectedContinents)
      
      if (selected.has(continentId)) {
        selected.delete(continentId)
      } else {
        selected.add(continentId)
      }
      
      set({ selectedContinents: selected })
      get().applyFilters()
    },

    toggleRegion: (regionId) => {
      const state = get()
      const selected = new Set(state.selectedRegions)
      
      if (selected.has(regionId)) {
        selected.delete(regionId)
      } else {
        selected.add(regionId)
      }
      
      set({ selectedRegions: selected })
      get().applyFilters()
    },

    toggleCountry: (countryCode) => {
      const state = get()
      const selected = new Set(state.selectedCountries)
      
      if (selected.has(countryCode)) {
        selected.delete(countryCode)
      } else {
        selected.add(countryCode)
      }
      
      set({ selectedCountries: selected })
      get().applyFilters()
    },

    toggleBloc: (blocId) => {
      const state = get()
      const selected = new Set(state.selectedBlocs)
      
      if (selected.has(blocId)) {
        selected.delete(blocId)
      } else {
        selected.add(blocId)
      }
      
      set({ selectedBlocs: selected })
      get().applyFilters()
    },

    selectAllGeo: (level) => {
      const state = get()
      const engine = new FilterEngine()
      
      switch (level) {
        case 'continents':
          set({ selectedContinents: new Set(engine.getAllContinentIds()) })
          break
        case 'regions':
          set({ selectedRegions: new Set(engine.getAllRegionIds()) })
          break
        case 'countries':
          set({ selectedCountries: new Set(engine.getAllCountryCodes()) })
          break
        case 'blocs':
          set({ selectedBlocs: new Set(engine.getAllBlocIds()) })
          break
      }
      
      get().applyFilters()
    },

    selectNoneGeo: (level) => {
      switch (level) {
        case 'continents':
          set({ selectedContinents: new Set() })
          break
        case 'regions':
          set({ selectedRegions: new Set() })
          break
        case 'countries':
          set({ selectedCountries: new Set() })
          break
        case 'blocs':
          set({ selectedBlocs: new Set() })
          break
      }
      
      get().applyFilters()
    },

    // ==================== Actions: Category Filters ====================
    toggleCategory: (categoryId) => {
      const state = get()
      const enabled = new Set(state.enabledCategories)
      
      if (enabled.has(categoryId)) {
        enabled.delete(categoryId)
      } else {
        enabled.add(categoryId)
      }
      
      set({ enabledCategories: enabled })
      get().applyFilters()
    },

    setCategoryFilter: (categoryId, filterId, values) => {
      const state = get()
      const filters = { ...state.categoryFilters }
      
      if (!filters[categoryId]) {
        filters[categoryId] = {}
      }
      
      filters[categoryId][filterId] = new Set(values)
      
      set({ categoryFilters: filters })
      get().applyFilters()
    },

    toggleCategoryFilterValue: (categoryId, filterId, value) => {
      const state = get()
      const filters = { ...state.categoryFilters }
      
      if (!filters[categoryId]) {
        filters[categoryId] = {}
      }
      
      if (!filters[categoryId][filterId]) {
        filters[categoryId][filterId] = new Set()
      }
      
      const filterValues = new Set(filters[categoryId][filterId])
      
      if (filterValues.has(value)) {
        filterValues.delete(value)
      } else {
        filterValues.add(value)
      }
      
      filters[categoryId][filterId] = filterValues
      
      set({ categoryFilters: filters })
      get().applyFilters()
    },

    // Set a range filter [min, max] for a category
    setRangeFilter: (categoryId, filterId, min, max) => {
      const state = get()
      const filters = { ...state.categoryFilters }
      
      if (!filters[categoryId]) {
        filters[categoryId] = {}
      }
      
      // Store as array [min, max] instead of Set
      filters[categoryId][filterId] = [min, max]
      
      set({ categoryFilters: filters })
      get().applyFilters()
    },

    // Clear a specific range filter
    clearRangeFilter: (categoryId, filterId) => {
      const state = get()
      const filters = { ...state.categoryFilters }
      
      if (filters[categoryId] && filters[categoryId][filterId]) {
        delete filters[categoryId][filterId]
        set({ categoryFilters: filters })
        get().applyFilters()
      }
    },

    // ==================== Actions: Search ====================
    setSearchQuery: (query) => {
      set({ searchQuery: query })
      get().applyFilters()
    },

    // ==================== Actions: Apply Filters ====================
    applyFilters: () => {
      const state = get()
      const engine = new FilterEngine()
      
      const filtered = engine.filter(state.points, {
        geoLevel: state.geoLevel,
        selectedContinents: state.selectedContinents,
        selectedRegions: state.selectedRegions,
        selectedCountries: state.selectedCountries,
        selectedBlocs: state.selectedBlocs,
        enabledCategories: state.enabledCategories,
        categoryFilters: state.categoryFilters,
        searchQuery: state.searchQuery
      })
      
      set({ filteredPoints: filtered })
    },

    // ==================== Actions: Reset ====================
    resetFilters: () => {
      set({
        geoLevel: 'continents',
        selectedContinents: new Set(),
        selectedRegions: new Set(),
        selectedCountries: new Set(),
        selectedBlocs: new Set(),
enabledCategories: new Set(['minerals', 'energy', 'ports']),
        categoryFilters: {},
        searchQuery: ''
      })
      
      const state = get()
      set({ filteredPoints: state.points })
    },

    // ==================== Computed: Get Counts ====================
    getGeoCount: (level, id) => {
      const state = get()
      const engine = new FilterEngine()
      return engine.countByGeo(state.filteredPoints, level, id)
    },

    getCategoryCount: (categoryId) => {
      const state = get()
      return state.filteredPoints.filter(p => p.properties.category === categoryId).length
    },

    getFilterValueCount: (categoryId, filterId, value) => {
      const state = get()
      const engine = new FilterEngine()
      return engine.countByFilterValue(state.filteredPoints, categoryId, filterId, value)
    }
  }))
)

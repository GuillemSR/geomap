/**
 * RangeFilter - Dual slider component for numeric range filtering
 */
import { useState, useEffect, useCallback } from 'react'
import { X } from 'lucide-react'

export default function RangeFilter({ 
  filterConfig, 
  categoryId, 
  currentValue, 
  onRangeChange, 
  onClear 
}) {
  const { id: filterId, name, min, max, step = 1, unit = '' } = filterConfig
  
  // Local state for smooth slider interaction
  const [localMin, setLocalMin] = useState(currentValue?.[0] ?? min)
  const [localMax, setLocalMax] = useState(currentValue?.[1] ?? max)
  const [isDragging, setIsDragging] = useState(false)

  // Sync with external value changes
  useEffect(() => {
    if (!isDragging) {
      setLocalMin(currentValue?.[0] ?? min)
      setLocalMax(currentValue?.[1] ?? max)
    }
  }, [currentValue, min, max, isDragging])

  // Debounced update to store
  const handleApply = useCallback(() => {
    if (localMin !== min || localMax !== max) {
      onRangeChange(categoryId, filterId, localMin, localMax)
    }
  }, [categoryId, filterId, localMin, localMax, min, max, onRangeChange])

  // Handle min slider change
  const handleMinChange = (e) => {
    const value = parseFloat(e.target.value)
    if (value <= localMax) {
      setLocalMin(value)
    }
  }

  // Handle max slider change  
  const handleMaxChange = (e) => {
    const value = parseFloat(e.target.value)
    if (value >= localMin) {
      setLocalMax(value)
    }
  }

  // Apply on mouse up or touch end
  const handleDragEnd = () => {
    setIsDragging(false)
    handleApply()
  }

  const handleDragStart = () => {
    setIsDragging(true)
  }

  // Handle input field changes
  const handleInputMin = (e) => {
    const value = parseFloat(e.target.value)
    if (!isNaN(value) && value >= min && value <= localMax) {
      setLocalMin(value)
    }
  }

  const handleInputMax = (e) => {
    const value = parseFloat(e.target.value)
    if (!isNaN(value) && value <= max && value >= localMin) {
      setLocalMax(value)
    }
  }

  const handleInputBlur = () => {
    handleApply()
  }

  // Check if filter is active
  const isActive = currentValue && (currentValue[0] !== min || currentValue[1] !== max)

  // Calculate percentage positions for visual slider
  const minPercent = ((localMin - min) / (max - min)) * 100
  const maxPercent = ((localMax - min) / (max - min)) * 100

  // Format display value
  const formatValue = (value) => {
    if (value >= 1000) {
      return `${(value / 1000).toFixed(1)}k`
    }
    return value.toString()
  }

  return (
    <div className="range-filter">
      <div className="range-filter-header">
        <span className="range-filter-name">{name}</span>
        {isActive && (
          <button 
            className="range-filter-clear" 
            onClick={() => onClear(categoryId, filterId)}
            title="Limpiar filtro"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Value display */}
      <div className="range-filter-values">
        <div className="range-input-group">
          <input
            type="number"
            value={localMin}
            onChange={handleInputMin}
            onBlur={handleInputBlur}
            min={min}
            max={localMax}
            step={step}
            className="range-input"
          />
          <span className="range-unit">{unit}</span>
        </div>
        <span className="range-separator">—</span>
        <div className="range-input-group">
          <input
            type="number"
            value={localMax}
            onChange={handleInputMax}
            onBlur={handleInputBlur}
            min={localMin}
            max={max}
            step={step}
            className="range-input"
          />
          <span className="range-unit">{unit}</span>
        </div>
      </div>

      {/* Dual range slider */}
      <div className="range-slider-container">
        {/* Track background */}
        <div className="range-slider-track">
          {/* Active range highlight */}
          <div 
            className="range-slider-range"
            style={{
              left: `${minPercent}%`,
              width: `${maxPercent - minPercent}%`
            }}
          />
        </div>

        {/* Min slider */}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={localMin}
          onChange={handleMinChange}
          onMouseDown={handleDragStart}
          onMouseUp={handleDragEnd}
          onTouchStart={handleDragStart}
          onTouchEnd={handleDragEnd}
          className="range-slider range-slider-min"
        />

        {/* Max slider */}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={localMax}
          onChange={handleMaxChange}
          onMouseDown={handleDragStart}
          onMouseUp={handleDragEnd}
          onTouchStart={handleDragStart}
          onTouchEnd={handleDragEnd}
          className="range-slider range-slider-max"
        />
      </div>

      {/* Quick range labels */}
      <div className="range-labels">
        <span>{formatValue(min)}{unit}</span>
        <span>{formatValue(max)}{unit}</span>
      </div>
    </div>
  )
}

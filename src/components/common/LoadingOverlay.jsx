import { Loader2 } from 'lucide-react'

export default function LoadingOverlay({ message = 'Cargando...' }) {
  return (
    <div className="loading-overlay">
      <div className="loading-content">
        <Loader2 className="loading-spinner" size={48} />
        <p className="loading-message">{message}</p>
      </div>
    </div>
  )
}

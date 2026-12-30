import { useMemo } from 'react'
import QRCode from 'qrcode'

/** QR modules as one SVG path: works on the server and stays sharp at any size. */
export function QrSvg({ payload, label, className }: { payload: string; label: string; className?: string }) {
  const { size, path } = useMemo(() => {
    const { modules } = QRCode.create(payload, { errorCorrectionLevel: 'M' })
    let d = ''
    for (let y = 0; y < modules.size; y++)
      for (let x = 0; x < modules.size; x++) if (modules.get(y, x)) d += `M${x} ${y}h1v1h-1z`
    return { size: modules.size, path: d }
  }, [payload])
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className={className}>
      <path d={path} fill="currentColor" />
    </svg>
  )
}

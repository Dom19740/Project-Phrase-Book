import { useEffect, useState } from 'react'
import * as QRCode from 'qrcode'
import { X } from 'lucide-react'
import { restoreBrightness, setMaxBrightness } from '../lib/screenBrightness'

interface Props {
  url: string
  onClose: () => void
}

/** Fullscreen, full-brightness QR code for a share link - meant to be scanned off this screen directly. */
export function ShareQrOverlay({ url, onClose }: Props) {
  const [dataUrl, setDataUrl] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    QRCode.toDataURL(url, { margin: 1, width: 640, errorCorrectionLevel: 'medium' }).then((data) => {
      if (!cancelled) setDataUrl(data)
    })
    setMaxBrightness()
    return () => {
      cancelled = true
      restoreBrightness()
    }
  }, [url])

  return (
    <div className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-6 bg-white p-6">
      <button
        type="button"
        onClick={onClose}
        className="absolute top-4 right-4 rounded-[10px] p-2 text-black/60 hover:bg-black/5 active:scale-95 transition-all"
        aria-label="Close"
      >
        <X size={24} strokeWidth={2.5} />
      </button>
      {dataUrl ? (
        <img src={dataUrl} alt="Share link QR code" className="w-full max-w-sm" />
      ) : (
        <div className="size-64 max-w-sm animate-pulse rounded-2xl bg-black/5" />
      )}
      <p className="max-w-xs break-all text-center text-xs text-black/50">{url}</p>
    </div>
  )
}

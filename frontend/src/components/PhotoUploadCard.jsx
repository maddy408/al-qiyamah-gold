import { useRef } from 'react'
import BillPhotoImg from './BillPhotoImg'

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Failed to read image file'))
    reader.readAsDataURL(file)
  })
}

export default function PhotoUploadCard({
  title,
  subtitle,
  value,
  savedPath,
  capture = 'environment',
  testIdPrefix = 'photo',
  onChange,
}) {
  const uploadRef = useRef(null)
  const cameraRef = useRef(null)

  const hasPreview = Boolean(value?.dataUrl || savedPath)

  async function handleFileSelect(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const dataUrl = await fileToDataUrl(file)
    onChange({ file, dataUrl })
  }

  return (
    <div
      data-testid={`${testIdPrefix}-card`}
      className="rounded-xl border border-[#F2D3E2] bg-[#FFF8FB] p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-[13.5px] font-bold text-brand-magenta">{title}</div>
          {subtitle && <div className="text-[11px] text-[#6B7280]">{subtitle}</div>}
        </div>
        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-[#6B7280] border border-[#F2D3E2]">
          Optional
        </span>
      </div>

      {/* Hidden file inputs: one for gallery/file upload, one for camera capture */}
      <input
        ref={uploadRef}
        type="file"
        accept="image/*"
        data-testid={`${testIdPrefix}-upload-input`}
        className="hidden"
        onChange={handleFileSelect}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture={capture}
        data-testid={`${testIdPrefix}-camera-input`}
        className="hidden"
        onChange={handleFileSelect}
      />

      {hasPreview ? (
        <div className="mt-2.5 space-y-2">
          <div className="flex h-32 w-full items-center justify-center overflow-hidden rounded-lg border border-[#EBC5D6] bg-white p-1.5">
            <BillPhotoImg
              dataUrl={value?.dataUrl}
              path={value?.dataUrl ? undefined : savedPath}
              alt={title}
              className="max-h-full max-w-full object-contain"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-testid={`${testIdPrefix}-replace-btn`}
              onClick={() => uploadRef.current?.click()}
              className="btn-outline flex-1 !py-1.5 text-xs"
            >
              Replace
            </button>
            <button
              type="button"
              data-testid={`${testIdPrefix}-camera-btn`}
              onClick={() => cameraRef.current?.click()}
              className="btn-outline !py-1.5 text-xs"
              title="Retake with camera"
            >
              Camera
            </button>
            <button
              type="button"
              data-testid={`${testIdPrefix}-remove-btn`}
              onClick={() => onChange(null)}
              className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
            >
              Remove
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-2.5 flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-[#E8B8CE] bg-white/80 px-3 py-3.5 text-center">
          <svg
            className="mb-1.5 h-6 w-6 text-[#C80860]/70"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 7a2 2 0 012-2h2l1.5-2h7L17 5h2a2 2 0 012 2v11a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
            <circle cx="12" cy="12" r="3.5" />
          </svg>
          <div className="mb-2.5 text-xs text-[#6B7280]">Upload an image or capture via camera</div>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              data-testid={`${testIdPrefix}-upload-btn`}
              onClick={() => uploadRef.current?.click()}
              className="btn-primary !py-1.5 !px-3.5 text-xs"
            >
              Upload Photo
            </button>
            <button
              type="button"
              data-testid={`${testIdPrefix}-camera-btn`}
              onClick={() => cameraRef.current?.click()}
              className="btn-outline !py-1.5 !px-3.5 text-xs"
            >
              Camera
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

import { useMemo, useRef, useState } from 'react'
import { Search, Upload } from 'lucide-react'
import { assetCategories, assetLibrary } from '../data/assetLibrary'

const acceptedTypes = ['image/svg+xml', 'image/png', 'image/jpeg', 'image/webp']
const acceptedExtensions = ['svg', 'png', 'jpg', 'jpeg', 'webp']
const maxFileSize = 5 * 1024 * 1024

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('read failed'))
    reader.readAsDataURL(file)
  })
}

export default function AssetPanel({ uploadedAssets = [], onUpload, onAddAsset }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [error, setError] = useState('')
  const [lastAddedId, setLastAddedId] = useState(null)
  const fileInputRef = useRef(null)

  const assets = useMemo(
    () => [...uploadedAssets, ...assetLibrary],
    [uploadedAssets],
  )
  const filteredAssets = useMemo(() => {
    const search = query.trim().toLowerCase()
    return assets.filter((asset) => {
      const inCategory = category === 'all' || asset.category === category
      const matchesSearch =
        !search ||
        asset.name.toLowerCase().includes(search) ||
        asset.tags?.some((tag) => tag.toLowerCase().includes(search))
      return inCategory && matchesSearch
    })
  }, [assets, category, query])

  const addAsset = (asset) => {
    onAddAsset?.(asset)
    setLastAddedId(asset.id)
  }

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || [])
    if (!files.length) return

    const validFiles = []
    let rejected = false

    for (const file of files) {
      const extension = file.name.split('.').pop()?.toLowerCase()
      const supported =
        acceptedTypes.includes(file.type) || acceptedExtensions.includes(extension)
      if (!supported || file.size > maxFileSize) {
        rejected = true
        continue
      }
      validFiles.push({ file, extension })
    }

    setError(
      rejected
        ? 'Only SVG, PNG, JPG and WebP files up to 5 MB are supported.'
        : '',
    )

    try {
      const loaded = await Promise.all(
        validFiles.map(async ({ file, extension }, index) => ({
          id: `upload-${Date.now()}-${index}-${file.name}`,
          name: file.name.replace(/\.[^.]+$/, ''),
          type: file.type || `image/${extension}`,
          category: 'uploads',
          tags: ['upload', file.name.toLowerCase()],
          src: await readAsDataUrl(file),
        })),
      )

      if (!loaded.length) return
      loaded.forEach((asset) => {
        onUpload?.(asset)
        addAsset(asset)
      })
      setCategory('all')
      setQuery('')
    } catch {
      setError('Could not read one of the selected files. Please try again.')
    }
  }

  return (
    <aside className="flex w-[320px] shrink-0 flex-col border-r border-line bg-panel">
      <div className="shrink-0 border-b border-line px-4 py-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-medium tracking-[-0.01em]">Assets</h2>
          <button
            type="button"
            title="Upload asset"
            aria-label="Upload asset"
            onClick={() => fileInputRef.current?.click()}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-card text-muted transition-colors hover:border-accent hover:text-accent"
          >
            <Upload size={15} strokeWidth={1.8} />
          </button>
        </div>

        <div className="relative mt-3">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search assets"
            aria-label="Search assets"
            className="h-9 w-full rounded-lg border border-line bg-card pl-9 pr-3 text-[12px] text-ink outline-none placeholder:text-faint focus:border-accent"
          />
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {assetCategories.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCategory(item.id)}
              aria-pressed={category === item.id}
              className={`rounded-full border px-2.5 py-1 text-[10px] transition-colors ${
                category === item.id
                  ? 'border-accent bg-card text-accent'
                  : 'border-line bg-card text-muted hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {filteredAssets.length ? (
          <div className="grid grid-cols-3 gap-2.5">
            {filteredAssets.map((asset) => {
              const selected = lastAddedId === asset.id
              return (
                <button
                  key={asset.id}
                  type="button"
                  draggable
                  title={`Add ${asset.name} to canvas`}
                  aria-pressed={selected}
                  onClick={() => addAsset(asset)}
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = 'copy'
                    event.dataTransfer.setData('text/plain', asset.id)
                  }}
                  className={`rounded-lg border p-1.5 text-left transition-colors ${
                    selected
                      ? 'border-accent bg-card'
                      : 'border-line bg-card hover:border-[#555]'
                  }`}
                >
                  <div className="flex aspect-square items-center justify-center overflow-hidden rounded-md bg-[#222] p-2">
                    <img
                      src={asset.src}
                      alt=""
                      draggable={false}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <p
                    className={`mt-1.5 truncate text-center text-[10px] ${
                      selected ? 'text-accent' : 'text-muted'
                    }`}
                  >
                    {asset.name}
                  </p>
                </button>
              )
            })}
          </div>
        ) : (
          <p className="rounded-lg border border-line bg-card px-3 py-6 text-center text-[11px] text-faint">
            No assets match your search.
          </p>
        )}

        <div
          role="button"
          tabIndex={0}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              fileInputRef.current?.click()
            }
          }}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault()
            handleFiles(event.dataTransfer.files)
          }}
          className="mt-4 cursor-pointer rounded-xl border border-dashed border-line bg-card px-4 py-6 text-center transition-colors hover:border-accent"
        >
          <Upload size={18} strokeWidth={1.7} className="mx-auto text-accent" />
          <p className="mt-2 text-[11px] text-ink">Drop an image here</p>
          <p className="mt-1 text-[10px] text-faint">
            SVG, PNG, JPG or WebP · click to browse
          </p>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-line bg-card px-3 py-2 text-[11px] leading-relaxed text-ink"
          >
            {error}
          </p>
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".svg,.png,.jpg,.jpeg,.webp,image/svg+xml,image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(event) => {
            handleFiles(event.target.files)
            event.target.value = ''
          }}
        />
      </div>
    </aside>
  )
}

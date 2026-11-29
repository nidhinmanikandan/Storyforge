import { useState } from 'react'
import { X } from 'lucide-react'
import AssetPanel from './components/AssetPanel'
import IconRail from './components/IconRail'
import PropertiesPanel from './components/PropertiesPanel'
import StoryPoster from './components/StoryPoster'
import TopNavbar from './components/TopNavbar'
import TopicPanel from './components/TopicPanel'
import Workspace from './components/Workspace'
import useDesignHistory from './hooks/useDesignHistory'
import { defaultDesign, getIllustration, paletteKeys } from './data/templates'

const API_URL = 'http://localhost:5000/api/generate'

export default function App() {
  const [topic, setTopic] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState('')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [activeTool, setActiveTool] = useState('text')
  const [uploadedAssets, setUploadedAssets] = useState([])
  const { design, updateDesign, undo, redo, canUndo, canRedo } = useDesignHistory(defaultDesign)

  const handleGenerate = async () => {
    const cleanTopic = topic.trim()
    if (isGenerating || !cleanTopic) return

    setIsGenerating(true)
    setError('')

    try {
      let response
      try {
        response = await fetch(API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ topic: cleanTopic }),
        })
      } catch {
        throw new Error('Cannot reach the backend. Make sure it is running and try again.')
      }

      const data = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(data?.error || `Request failed with status ${response.status}.`)
      }

      const { topic: returnedTopic, category, title, description } = data || {}
      if (
        !returnedTopic?.trim() ||
        !category?.trim() ||
        !title?.trim() ||
        !description?.trim()
      ) {
        throw new Error('The server returned an incomplete story. Please try again.')
      }

      const nextTopic = returnedTopic.trim()
      updateDesign({
        topic: nextTopic,
        category: category.trim(),
        title: title.trim(),
        description: description.trim(),
        illustration: getIllustration(nextTopic),
        showIllustration: true,
        assetId: null,
        assetSrc: null,
      })
    } catch (err) {
      setError(err.message || 'Could not generate the story. Please try again.')
    } finally {
      setIsGenerating(false)
    }
  }

  const handleVariation = () => {
    updateDesign((current) => {
      const currentIndex = paletteKeys.indexOf(current.palette)
      const nextPalette = paletteKeys[(currentIndex + 1) % paletteKeys.length]
      const nextLayout = current.layout === 'editorial' ? 'centered' : 'editorial'
      const sizeOptions = [110, 130, 150]
      const sizeIndex = sizeOptions.indexOf(current.fontSize)
      const nextSize = sizeOptions[(sizeIndex + 1) % sizeOptions.length]
      return {
        palette: nextPalette,
        layout: nextLayout,
        fontSize: nextSize,
        alignment: nextLayout === 'centered' ? 'center' : current.alignment,
      }
    })
  }

  const handleUploadAsset = (asset) => {
    setUploadedAssets((current) => [asset, ...current])
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-workspace font-sans text-ink">
      <div className="flex min-h-0 min-w-[1100px] flex-1 flex-col">
        <TopNavbar onPreview={() => setPreviewOpen(true)} />

        <div className="flex min-h-0 flex-1">
          <IconRail activeTool={activeTool} onToolChange={setActiveTool} />
          {activeTool === 'images' ? (
            <AssetPanel
              design={design}
              updateDesign={updateDesign}
              uploadedAssets={uploadedAssets}
              onUpload={handleUploadAsset}
            />
          ) : (
            <TopicPanel
              topic={topic}
              onTopicChange={setTopic}
              onGenerate={handleGenerate}
              isGenerating={isGenerating}
              error={error}
              design={design}
            />
          )}
          <Workspace
            design={design}
            isGenerating={isGenerating}
            onUndo={undo}
            onRedo={redo}
            canUndo={canUndo}
            canRedo={canRedo}
          />
          <PropertiesPanel
            design={design}
            updateDesign={updateDesign}
            onGenerateVariation={handleVariation}
          />
        </div>
      </div>

      {previewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-8"
          onClick={() => setPreviewOpen(false)}
        >
          <button
            type="button"
            aria-label="Close preview"
            onClick={() => setPreviewOpen(false)}
            className="absolute right-6 top-6 flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-muted hover:text-ink"
          >
            <X size={17} strokeWidth={1.8} />
          </button>
          <div className="flex flex-col items-center gap-4" onClick={(event) => event.stopPropagation()}>
            <span className="text-[10px] uppercase tracking-[0.24em] text-muted">
              Preview · Instagram Story
            </span>
            <div
              className="overflow-hidden rounded-md border border-line shadow-[0_30px_90px_rgba(0,0,0,0.7)]"
              style={{ width: 432, height: 768 }}
            >
              <StoryPoster design={design} isGenerating={isGenerating} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

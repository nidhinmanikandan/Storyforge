import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import AIDesignPanel from './components/AIDesignPanel'
import AssetPanel from './components/AssetPanel'
import ElementsPanel from './components/ElementsPanel'
import ExportDialog from './components/ExportDialog'
import IconRail from './components/IconRail'
import LayersPanel from './components/LayersPanel'
import PropertiesPanel from './components/PropertiesPanel'
import StoryPoster from './components/StoryPoster'
import TopNavbar from './components/TopNavbar'
import TemplatesPanel from './components/TemplatesPanel'
import TopicPanel from './components/TopicPanel'
import Workspace from './components/Workspace'
import { migrateDocumentContentRoles } from './data/contentRoles'
import useCanvasInteraction from './hooks/useCanvasInteraction'
import useDesignHistory from './hooks/useDesignHistory'
import useLayerEditor from './hooks/useLayerEditor'
import { assetLibrary } from './data/assetLibrary'
import { defaultDocument } from './data/defaultLayers'
import { paletteKeys } from './data/templates'
import { applyIntelligentDesign } from './designEngine'

import { isTypingTarget } from './utils/layerUtils'
import { instantiateTemplateDocument } from './utils/templateUtils'
import { apiUrl } from './utils/apiUrl'

const API_URL = apiUrl('/api/generate')

export default function App() {
  const [topic, setTopic] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState('')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [activeTool, setActiveTool] = useState('text')
  const [uploadedAssets, setUploadedAssets] = useState([])
  const posterRef = useRef(null)

  const {
    design,
    updateDesign,
    beginGesture,
    commitGesture,
    cancelGesture,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useDesignHistory(migrateDocumentContentRoles(defaultDocument))

  const editor = useLayerEditor({
    design,
    updateDesign,
    beginGesture,
    commitGesture,
    cancelGesture,
  })

  const interaction = useCanvasInteraction({
    design,
    selectedId: editor.selectedId,
    selectedLayer: editor.selectedLayer,
    beginGesture,
    commitGesture,
    setSelectedId: editor.setSelectedId,
    beginTextEdit: editor.beginTextEdit,
    updateLayer: editor.updateLayer,
    updateText: editor.updateText,
    finishTextEdit: editor.finishTextEdit,
    canvasRef: posterRef,
  })

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (isTypingTarget(event.target)) return
      const modifier = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()

      if (modifier && key === 'z') {
        event.preventDefault()
        if (event.shiftKey) redo()
        else undo()
        return
      }
      if (modifier && key === 'y') {
        event.preventDefault()
        redo()
        return
      }
      if (modifier && key === 'd') {
        event.preventDefault()
        if (editor.selectedId) editor.duplicate(editor.selectedId)
        return
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && editor.selectedId) {
        event.preventDefault()
        editor.deleteLayer(editor.selectedId)
        return
      }
      if (event.key === 'Escape') {
        editor.finishTextEdit(true)
        editor.setSelectedId(null)
        return
      }

      if (!editor.selectedId) return
      const step = event.shiftKey ? 10 : 1
      const moves = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      }
      const move = moves[event.key]
      if (move) {
        event.preventDefault()
        editor.moveLayerBy(editor.selectedId, move[0], move[1])
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [editor, redo, undo])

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
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ topic: cleanTopic }),
        })
      } catch {
        throw new Error('Cannot reach the backend. Make sure it is running and try again.')
      }

      const data = await response.json().catch(() => null)
      if (response.status === 401) {
        window.location.assign('/?instagram=session_expired')
        return
      }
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

      editor.updateAiText({
        topic: returnedTopic.trim(),
        category: category.trim(),
        title: title.trim(),
        description: description.trim(),
      })
    } catch (err) {
      setError(err.message || 'Could not generate the story. Please try again.')
    } finally {
      setIsGenerating(false)
    }
  }

  const handleVariation = () => {
    const currentIndex = paletteKeys.indexOf(design.palette)
    const nextPalette = paletteKeys[(currentIndex + 1) % paletteKeys.length]
    const nextLayout = design.layout === 'editorial' ? 'centered' : 'editorial'
    const nextAlignment = nextLayout === 'centered' ? 'center' : 'left'
    editor.applyTemplate({
      palette: nextPalette,
      layout: nextLayout,
      alignment: nextAlignment,
    })
  }

  const handleUploadAsset = (asset) => {
    setUploadedAssets((current) => [asset, ...current])
  }

  const handleAssetDrop = (assetId, point) => {
    const asset = [...uploadedAssets, ...assetLibrary].find((item) => item.id === assetId)
    if (!asset) return
    editor.addAssetLayer(asset, { x: point.x - 180, y: point.y - 180 })
  }

  const handleInsertElement = (type) => {
    if (type === 'text') editor.addTextLayer()
    else editor.addShapeLayer(type)
  }

  const handleApplyTemplate = (document, assets = []) => {
    if (!document) return
    editor.finishTextEdit(true)
    const nextDesign = instantiateTemplateDocument(document)
    updateDesign(() => nextDesign)
    editor.setSelectedId(null)

    if (assets.length) {
      setUploadedAssets((current) => {
        const ids = new Set(current.map((asset) => asset.id))
        const sources = new Set(current.map((asset) => asset.src))
        const additions = assets.filter(
          (asset) => !ids.has(asset.id) && !sources.has(asset.src),
        )
        return additions.length ? [...additions, ...current] : current
      })
    }
  }

  const handleApplyAiDesign = ({
    plan,
    settings,
    templates,
    assets,
    style = 'auto',
    prompt = '',
    variationSeed = 0,
    previousComposition = null,
  }) => {
    const baseDesign = editor.cancelTextEdit() || design
    const result = applyIntelligentDesign({
      design: baseDesign,
      plan,
      settings,
      style,
      prompt,
      assets,
      templates,
      variationSeed,
      previousComposition,
    })

    if (result.assetsToAdd.length) {
      setUploadedAssets((current) => {
        const ids = new Set(current.map((asset) => asset.id))
        const sources = new Set(current.map((asset) => asset.src))
        const additions = result.assetsToAdd.filter(
          (asset) =>
            !assetLibrary.some((item) => item.id === asset.id) &&
            !ids.has(asset.id) &&
            !sources.has(asset.src),
        )
        return additions.length ? [...additions, ...current] : current
      })
    }

    updateDesign(() => result.design)
    editor.setSelectedId(null)
    return result
  }

  const handleUpdateAsset = (id, patch) => {
    setUploadedAssets((current) =>
      current.map((asset) => (asset.id === id ? { ...asset, ...patch } : asset)),
    )
  }

  const editorProps = {
    interactive: true,
    selectedId: editor.selectedId,
    editingId: editor.editingId,
    onSelectLayer: editor.setSelectedId,
    onLayerPointerDown: interaction.onLayerPointerDown,
    onLayerDoubleClick: interaction.onLayerDoubleClick,
    onHandlePointerDown: interaction.onHandlePointerDown,
    onTextChange: interaction.onTextChange,
    onTextFinish: interaction.onTextFinish,
  }

  let sidePanel
  if (activeTool === 'layers') {
    sidePanel = (
      <LayersPanel
        layers={editor.layers}
        selectedId={editor.selectedId}
        onSelectLayer={editor.setSelectedId}
        onRenameLayer={(id, name) => editor.updateLayer(id, { name })}
        onToggleVisible={(id, visible) => editor.updateLayer(id, { visible })}
        onToggleLock={(id, locked) => editor.updateLayer(id, { locked })}
        onDuplicateLayer={editor.duplicate}
        onDeleteLayer={editor.deleteLayer}
        onReorderLayer={editor.reorder}
      />
    )
  } else if (activeTool === 'images') {
    sidePanel = (
      <AssetPanel
        uploadedAssets={uploadedAssets}
        onUpload={handleUploadAsset}
        onUpdateAsset={handleUpdateAsset}
        onAddAsset={editor.addAssetLayer}
      />
    )
  } else if (activeTool === 'ai') {
    sidePanel = (
      <AIDesignPanel
        design={design}
        uploadedAssets={uploadedAssets}
        onApply={handleApplyAiDesign}
      />
    )
  } else if (activeTool === 'elements') {
    sidePanel = <ElementsPanel onInsert={handleInsertElement} />
  } else if (activeTool === 'templates') {
    sidePanel = <TemplatesPanel design={design} onApplyTemplate={handleApplyTemplate} />
  } else {
    sidePanel = (
      <TopicPanel
        topic={topic}
        onTopicChange={setTopic}
        onGenerate={handleGenerate}
        isGenerating={isGenerating}
        error={error}
        design={design}
      />
    )
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-workspace font-sans text-ink">
      <div className="flex min-h-0 min-w-[1100px] flex-1 flex-col">
        <TopNavbar
          onPreview={() => setPreviewOpen(true)}
          onExport={() => setExportOpen(true)}
        />

        <div className="flex min-h-0 flex-1">
          <IconRail activeTool={activeTool} onToolChange={setActiveTool} />
          {sidePanel}
          <Workspace
            design={design}
            isGenerating={isGenerating}
            onUndo={undo}
            onRedo={redo}
            canUndo={canUndo}
            canRedo={canRedo}
            posterRef={posterRef}
            onAssetDrop={handleAssetDrop}
            editorProps={editorProps}
          />
          <PropertiesPanel
            design={design}
            selectedLayer={editor.selectedLayer}
            onUpdateLayer={editor.updateLayer}
            onArrange={editor.arrange}
            onDuplicate={editor.duplicate}
            onDelete={editor.deleteLayer}
            onPaletteChange={editor.changePalette}
            onLayoutChange={editor.changeLayout}
            onGenerateVariation={handleVariation}
          />
        </div>
      </div>

      {exportOpen && (
        <ExportDialog design={design} onClose={() => setExportOpen(false)} />
      )}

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

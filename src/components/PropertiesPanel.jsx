import { useRef, useState } from 'react'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  BringToFront,
  ChevronDown,
  Copy,
  Lock,
  SendToBack,
  Settings2,
  Shuffle,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react'
import PanelSection from './ui/PanelSection'
import { COLOR_ROLES } from '../data/aiDesignMetadata'
import { CONTENT_ROLES, getContentRole } from '../data/contentRoles'
import { illustrations, layouts, paletteKeys, palettes } from '../data/templates'
import {
  PATTERN_BOUNDS,
  PROCEDURAL_PATTERN_LIST,
  defaultPatternParams,
  sanitizePatternParams,
} from '../designEngine/proceduralGraphics.js'

const fonts = [
  { value: 'Inter, sans-serif', label: 'Inter' },
  { value: 'Google Sans, Inter, sans-serif', label: 'Google Sans' },
  { value: 'Poppins, sans-serif', label: 'Poppins' },
  { value: 'Georgia, serif', label: 'Georgia' },
]

const weights = [
  { value: 500, label: 'Medium' },
  { value: 600, label: 'Semibold' },
  { value: 700, label: 'Bold' },
  { value: 800, label: 'Extra Bold' },
]

const alignments = [
  { value: 'left', icon: AlignLeft, label: 'Align left' },
  { value: 'center', icon: AlignCenter, label: 'Align center' },
  { value: 'right', icon: AlignRight, label: 'Align right' },
]

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

function NumberField({ label, value, onChange, disabled = false, min, step = 1, suffix }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[10px] text-faint">{label}</span>
      <span className="relative block">
        <input
          type="number"
          value={Number.isFinite(value) ? Math.round(value * 100) / 100 : 0}
          disabled={disabled}
          min={min}
          step={step}
          onChange={(event) => {
            const next = Number(event.target.value)
            if (Number.isFinite(next)) onChange(next)
          }}
          className="h-9 w-full rounded-lg border border-line bg-card px-3 pr-8 text-[12px] text-ink outline-none focus:border-accent disabled:opacity-50"
        />
        {suffix && (
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-faint">
            {suffix}
          </span>
        )}
      </span>
    </label>
  )
}

function TextField({ label, value, onChange, multiline = false, disabled = false }) {
  const Tag = multiline ? 'textarea' : 'input'
  return (
    <label className="block">
      <span className="mb-1.5 block text-[10px] text-faint">{label}</span>
      <Tag
        value={value ?? ''}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        rows={multiline ? 4 : undefined}
        className={`w-full rounded-lg border border-line bg-card px-3 text-[12px] text-ink outline-none focus:border-accent disabled:opacity-50 ${
          multiline ? 'resize-none py-2 leading-relaxed' : 'h-9'
        }`}
      />
    </label>
  )
}

function SelectField({ label, value, onChange, options, ariaLabel, disabled = false }) {
  return (
    <label className="block">
      {label && <span className="mb-1.5 block text-[10px] text-faint">{label}</span>}
      <span className="relative block">
        <select
          value={value}
          disabled={disabled}
          aria-label={ariaLabel || label}
          onChange={(event) => onChange(event.target.value)}
          className="h-9 w-full appearance-none rounded-lg border border-line bg-card px-3 pr-8 text-[12px] text-ink outline-none focus:border-accent disabled:cursor-not-allowed disabled:opacity-50"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          size={14}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-faint"
        />
      </span>
    </label>
  )
}

function ColorField({ label, value, onChange }) {
  return (
    <label className="flex items-center justify-between rounded-lg border border-line bg-card px-3 py-2">
      <span className="text-[10px] text-faint">{label}</span>
      <span className="flex items-center gap-2">
        <span className="text-[10px] uppercase text-muted">{value || 'none'}</span>
        <input
          type="color"
          value={/^#[0-9a-f]{6}$/i.test(value || '') ? value : '#000000'}
          onChange={(event) => onChange(event.target.value)}
          aria-label={label}
          className="h-7 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
        />
      </span>
    </label>
  )
}

function TransformSection({ layer, onUpdate }) {
  return (
    <PanelSection title="Transform">
      <div className="grid grid-cols-2 gap-2.5">
        <NumberField label="X" value={layer.x} onChange={(x) => onUpdate({ x })} disabled={layer.locked} />
        <NumberField label="Y" value={layer.y} onChange={(y) => onUpdate({ y })} disabled={layer.locked} />
        <NumberField
          label="Width"
          value={layer.width}
          min={20}
          onChange={(width) => onUpdate({ width: Math.max(20, width) })}
          disabled={layer.locked}
        />
        <NumberField
          label="Height"
          value={layer.height}
          min={20}
          onChange={(height) => onUpdate({ height: Math.max(20, height) })}
          disabled={layer.locked}
        />
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-2.5">
        <NumberField
          label="Rotation"
          value={layer.rotation || 0}
          onChange={(rotation) => onUpdate({ rotation })}
          disabled={layer.locked}
          suffix="°"
        />
        <NumberField
          label="Opacity"
          value={Math.round((layer.opacity ?? 1) * 100)}
          min={0}
          onChange={(value) => onUpdate({ opacity: Math.min(1, Math.max(0, value / 100)) })}
          disabled={layer.locked}
          suffix="%"
        />
      </div>
    </PanelSection>
  )
}

function ArrangeSection({ layer, onArrange, onDuplicate, onDelete }) {
  const actions = [
    { id: 'front', label: 'Bring to front', icon: BringToFront },
    { id: 'forward', label: 'Bring forward', icon: ArrowUp },
    { id: 'backward', label: 'Send backward', icon: ArrowDown },
    { id: 'back', label: 'Send to back', icon: SendToBack },
  ]

  return (
    <PanelSection title="Arrange">
      <div className="grid grid-cols-4 gap-1.5">
        {actions.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            title={label}
            aria-label={label}
            disabled={layer.locked}
            onClick={() => onArrange(id)}
            className="flex h-9 items-center justify-center rounded-lg border border-line bg-card text-muted transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Icon size={14} strokeWidth={1.7} />
          </button>
        ))}
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          disabled={layer.locked}
          onClick={onDuplicate}
          className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-line bg-card text-[11px] text-muted transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Copy size={13} strokeWidth={1.7} />
          Duplicate
        </button>
        <button
          type="button"
          disabled={layer.locked}
          onClick={onDelete}
          className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-line bg-card text-[11px] text-muted transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 size={13} strokeWidth={1.7} />
          Delete
        </button>
      </div>
    </PanelSection>
  )
}

function ImageProperties({ layer, onUpdate }) {
  const inputRef = useRef(null)

  return (
    <PanelSection title="Image">
      <label className="flex items-center justify-between rounded-lg border border-line bg-card px-3 py-2.5 text-[11px] text-ink">
        <span>Lock aspect ratio</span>
        <input
          type="checkbox"
          checked={layer.aspectLocked !== false}
          disabled={layer.locked}
          onChange={(event) => onUpdate({ aspectLocked: event.target.checked })}
          className="h-4 w-4 accent-[var(--color-accent)]"
        />
      </label>
      <button
        type="button"
        disabled={layer.locked}
        onClick={() => inputRef.current?.click()}
        className="mt-2.5 flex h-9 w-full items-center justify-center rounded-lg border border-line bg-card text-[11px] text-muted transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
      >
        Replace image
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".svg,.png,.jpg,.jpeg,.webp,image/svg+xml,image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={async (event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (!file) return
          try {
            const src = await readAsDataUrl(file)
            onUpdate({ src, name: file.name.replace(/\.[^.]+$/, '') })
          } catch {
            // Ignore unreadable files.
          }
        }}
      />
    </PanelSection>
  )
}

function TextProperties({ layer, onUpdate }) {
  return (
    <>
      <PanelSection title="Template Settings">
        <div className="space-y-2">
          <SelectField
            label="Content role"
            value={getContentRole(layer)}
            disabled={layer.locked}
            ariaLabel="Content role"
            onChange={(contentRole) => onUpdate({ contentRole })}
            options={CONTENT_ROLES}
          />
          <p className="text-[10px] leading-relaxed text-faint">
            Static text stays unchanged when new AI content is generated.
          </p>
        </div>
      </PanelSection>
      <PanelSection title="Text">
        <TextField
          label="Content"
          value={layer.text}
          multiline
          disabled={layer.locked}
          onChange={(text) => onUpdate({ text })}
        />
      </PanelSection>
      <PanelSection title="Typography">
        <div className="space-y-3">
          <SelectField
            label="Font family"
            value={layer.fontFamily || 'Inter, sans-serif'}
            onChange={(fontFamily) => onUpdate({ fontFamily })}
            options={fonts}
          />
          <div className="grid grid-cols-2 gap-2.5">
            <NumberField
              label="Font size"
              value={layer.fontSize}
              min={8}
              disabled={layer.locked}
              onChange={(fontSize) => onUpdate({ fontSize: Math.max(8, fontSize) })}
            />
            <SelectField
              label="Font weight"
              value={String(layer.fontWeight || 400)}
              onChange={(value) => onUpdate({ fontWeight: Number(value) })}
              options={[
                { value: 400, label: 'Regular' },
                ...weights.map((item) => ({ value: String(item.value), label: item.label })),
              ]}
            />
          </div>
          <ColorField
            label="Text color"
            value={layer.color}
            onChange={(color) => onUpdate({ color })}
          />
          <div>
            <span className="mb-1.5 block text-[10px] text-faint">Text alignment</span>
            <div className="flex gap-1 rounded-lg border border-line bg-card p-1">
              {alignments.map(({ value, icon: Icon, label }) => (
                <button
                  key={value}
                  type="button"
                  title={label}
                  aria-label={label}
                  onClick={() => onUpdate({ textAlign: value })}
                  className={`flex h-7 flex-1 items-center justify-center rounded-md transition-colors ${
                    (layer.textAlign || 'left') === value
                      ? 'bg-[#353535] text-accent'
                      : 'text-faint hover:text-ink'
                  }`}
                >
                  <Icon size={15} strokeWidth={1.8} />
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <NumberField
              label="Line height"
              value={layer.lineHeight || 1.2}
              min={0.8}
              step={0.1}
              disabled={layer.locked}
              onChange={(lineHeight) => onUpdate({ lineHeight: Math.max(0.8, lineHeight) })}
            />
            <NumberField
              label="Letter spacing"
              value={layer.letterSpacing || 0}
              disabled={layer.locked}
              onChange={(letterSpacing) => onUpdate({ letterSpacing })}
            />
          </div>
        </div>
      </PanelSection>
    </>
  )
}

function ShapeProperties({ layer, onUpdate }) {
  const isLine = layer.shape === 'line'
  const isRect = layer.shape === 'rect'
  const isPath = layer.shape === 'path'

  return (
    <PanelSection title="Shape">
      <div className="space-y-2.5">
        {!isLine && (
          <ColorField label="Fill" value={layer.fill} onChange={(fill) => onUpdate({ fill })} />
        )}
        {!isPath && (
          <ColorField label="Stroke" value={layer.stroke} onChange={(stroke) => onUpdate({ stroke })} />
        )}
        {!isPath && (
          <NumberField
            label="Stroke width"
            value={layer.strokeWidth || 0}
            min={0}
            disabled={layer.locked}
            onChange={(strokeWidth) => onUpdate({ strokeWidth: Math.max(0, strokeWidth) })}
          />
        )}
        {isRect && (
          <NumberField
            label="Corner radius"
            value={layer.radius || 0}
            min={0}
            disabled={layer.locked}
            onChange={(radius) => onUpdate({ radius: Math.max(0, radius) })}
          />
        )}
      </div>
    </PanelSection>
  )
}

const PARAMETER_LABELS = {
  count: 'Count',
  density: 'Density',
  spacing: 'Spacing',
  strokeWidth: 'Stroke width',
  dotRadius: 'Dot radius',
  amplitude: 'Amplitude',
  dashLength: 'Dash length',
  rotation: 'Pattern rotation',
  nodeRadius: 'Node radius',
}

function ProceduralProperties({ layer, onUpdate }) {
  const params = sanitizePatternParams(layer.pattern, layer.patternParams)
  const parameterKeys = Object.keys(params)
  return (
    <PanelSection title="Procedural graphic">
      <div className="space-y-2.5">
        <SelectField
          label="Pattern"
          value={layer.pattern}
          disabled={layer.locked}
          onChange={(pattern) =>
            onUpdate({
              pattern,
              patternParams: defaultPatternParams(pattern),
            })
          }
          options={PROCEDURAL_PATTERN_LIST}
        />
        <ColorField
          label="Primary color"
          value={layer.patternColor}
          onChange={(patternColor) => onUpdate({ patternColor })}
        />
        <ColorField
          label="Accent color"
          value={layer.patternAccent}
          onChange={(patternAccent) => onUpdate({ patternAccent })}
        />
        <div className="grid grid-cols-2 gap-2.5">
          {parameterKeys.map((key) => {
            const [min, max] = PATTERN_BOUNDS[key] || [0, 100]
            return (
              <NumberField
                key={key}
                label={PARAMETER_LABELS[key] || key}
                value={params[key]}
                min={min}
                disabled={layer.locked}
                onChange={(value) =>
                  onUpdate({ patternParams: { ...params, [key]: Math.min(max, Math.max(min, value)) } })
                }
              />
            )
          })}
        </div>
      </div>
    </PanelSection>
  )
}

function VectorProperties({ layer, onUpdate }) {
  return (
    <PanelSection title="Vector artwork">
      <div className="space-y-2.5">
        <SelectField
          label="Artwork"
          value={layer.artType || 'tree'}
          onChange={(artType) => onUpdate({ artType })}
          options={illustrations.filter((item) => item.value !== 'none')}
        />
        <ColorField label="Fill" value={layer.fill} onChange={(fill) => onUpdate({ fill })} />
        <ColorField
          label="Stroke / accent"
          value={layer.secondary}
          onChange={(secondary) => onUpdate({ secondary })}
        />
      </div>
    </PanelSection>
  )
}

function AIControls({ layer, onUpdate }) {
  const isImageLayer = layer.type === 'image' || layer.type === 'svg'
  const isColorEligible = ['text', 'shape', 'svg', 'background', 'procedural'].includes(layer.type)
  const disabled = Boolean(layer.locked)

  return (
    <PanelSection title="AI controls">
      <div className="space-y-2.5">
        {isImageLayer && (
          <label className="flex items-center justify-between gap-3 rounded-lg border border-line bg-card px-3 py-2">
            <span className="text-[11px] text-muted">AI replaceable</span>
            <input
              type="checkbox"
              checked={layer.aiReplaceable === true}
              disabled={disabled}
              onChange={(event) => onUpdate({ aiReplaceable: event.target.checked })}
              className="h-4 w-4 accent-[var(--color-accent)]"
            />
          </label>
        )}

        {isColorEligible && (
          <SelectField
            label="Color role"
            value={layer.colorRole || ''}
            disabled={disabled}
            ariaLabel="Color role"
            onChange={(colorRole) => onUpdate({ colorRole: colorRole || null })}
            options={[{ value: '', label: 'None' }, ...COLOR_ROLES]}
          />
        )}

        <label className="flex items-center justify-between gap-3 rounded-lg border border-line bg-card px-3 py-2">
          <span className="text-[11px] text-muted">Protected from AI</span>
          <input
            type="checkbox"
            checked={layer.aiProtected === true}
            disabled={disabled}
            onChange={(event) => onUpdate({ aiProtected: event.target.checked })}
            className="h-4 w-4 accent-[var(--color-accent)]"
          />
        </label>

        <p className="text-[10px] leading-relaxed text-faint">
          Locked and protected layers are never changed. Static text is never rewritten.
        </p>
      </div>
    </PanelSection>
  )
}

function DocumentSettings({ design, onPaletteChange, onLayoutChange, onGenerateVariation }) {
  const palette = palettes[design.palette] || palettes.sage

  return (
    <>
      <PanelSection title="Document">
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-lg border border-line bg-card px-3 py-2.5">
            <span className="block text-[10px] text-faint">Width</span>
            <span className="text-[12px] text-ink">1080 px</span>
          </div>
          <div className="rounded-lg border border-line bg-card px-3 py-2.5">
            <span className="block text-[10px] text-faint">Height</span>
            <span className="text-[12px] text-ink">1920 px</span>
          </div>
        </div>
        <div className="mt-2.5 rounded-lg border border-line bg-card px-3 py-2.5">
          <span className="block text-[10px] text-faint">Background</span>
          <span className="flex items-center gap-2 text-[12px] text-ink">
            <span
              className="h-4 w-4 rounded border border-line"
              style={{ backgroundColor: palette.background }}
            />
            {palette.background}
          </span>
        </div>
      </PanelSection>

      <PanelSection title="Template">
        <div className="space-y-4">
          <SelectField
            label="Layout"
            value={design.layout}
            onChange={onLayoutChange}
            options={layouts}
          />
          <button
            type="button"
            onClick={onGenerateVariation}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-line bg-card text-[12px] font-medium text-ink transition-colors hover:border-accent hover:text-accent"
          >
            <Shuffle size={14} strokeWidth={1.8} />
            Generate Variation
          </button>
        </div>
      </PanelSection>

      <PanelSection title="Color Palette">
        <div className="space-y-2">
          {paletteKeys.map((key) => {
            const p = palettes[key]
            const active = design.palette === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => onPaletteChange(key)}
                className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors ${
                  active ? 'border-accent bg-card' : 'border-line bg-card hover:border-[#555]'
                }`}
              >
                <span className="flex gap-1">
                  {[p.background, p.shape, p.artwork].map((color) => (
                    <span
                      key={color}
                      className="h-4 w-4 rounded-full border border-line"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </span>
                <span className="text-[12px] text-ink">{p.label}</span>
              </button>
            )
          })}
        </div>
      </PanelSection>
    </>
  )
}

function AnimationTab() {
  return (
    <div className="flex h-full flex-col items-center px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full border border-line bg-card text-accent">
        <Sparkles size={19} strokeWidth={1.7} />
      </div>
      <h3 className="mt-4 text-[13px] font-medium">Animation</h3>
      <p className="mt-2 text-[11px] leading-relaxed text-faint">
        Motion presets and timing controls will appear here.
      </p>
    </div>
  )
}

export default function PropertiesPanel({
  design,
  selectedLayer,
  onUpdateLayer,
  onArrange,
  onDuplicate,
  onDelete,
  onPaletteChange,
  onLayoutChange,
  onGenerateVariation,
}) {
  const [activeTab, setActiveTab] = useState('design')
  const disabled = selectedLayer?.locked

  const updateSelected = (patch) => {
    if (!selectedLayer || disabled) return
    onUpdateLayer(selectedLayer.id, patch)
  }

  return (
    <aside className="flex w-[300px] shrink-0 flex-col border-l border-line bg-panel">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-5">
        <h2 className="text-[14px] font-medium tracking-[-0.01em]">Properties</h2>
        <Settings2 size={16} strokeWidth={1.7} className="text-faint" />
      </div>

      {selectedLayer ? (
        <div className="flex shrink-0 items-center justify-between border-b border-line px-5 py-3">
          <div className="min-w-0">
            <p className="truncate text-[12px] text-ink">{selectedLayer.name}</p>
            <p className="mt-0.5 text-[10px] uppercase tracking-[0.14em] text-faint">
              {selectedLayer.type} layer
            </p>
          </div>
          <button
            type="button"
            title={disabled ? 'Unlock layer' : 'Lock layer'}
            aria-label={disabled ? 'Unlock layer' : 'Lock layer'}
            onClick={() => onUpdateLayer(selectedLayer.id, { locked: !selectedLayer.locked })}
            className={disabled ? 'text-accent' : 'text-faint hover:text-accent'}
          >
            {disabled ? <Lock size={15} strokeWidth={1.7} /> : <Unlock size={15} strokeWidth={1.7} />}
          </button>
        </div>
      ) : (
        <div className="flex shrink-0 gap-1 border-b border-line px-4 py-3">
          {['design', 'animation'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`flex-1 rounded-lg border px-3 py-2 text-[12px] capitalize transition-colors ${
                activeTab === tab
                  ? 'border-line bg-card text-ink'
                  : 'border-transparent text-faint hover:text-muted'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {selectedLayer ? (
          <>
            <TransformSection layer={selectedLayer} onUpdate={updateSelected} />
            {selectedLayer.type === 'image' && (
              <ImageProperties layer={selectedLayer} onUpdate={updateSelected} />
            )}
            {selectedLayer.type === 'text' && (
              <TextProperties layer={selectedLayer} onUpdate={updateSelected} />
            )}
            {selectedLayer.type === 'shape' && (
              <ShapeProperties layer={selectedLayer} onUpdate={updateSelected} />
            )}
            {selectedLayer.type === 'procedural' && (
              <ProceduralProperties layer={selectedLayer} onUpdate={updateSelected} />
            )}
            {selectedLayer.type === 'svg' && (
              <VectorProperties layer={selectedLayer} onUpdate={updateSelected} />
            )}
            {selectedLayer.type === 'background' && (
              <PanelSection title="Background">
                <ColorField
                  label="Fill"
                  value={selectedLayer.fill}
                  onChange={(fill) => updateSelected({ fill })}
                />
              </PanelSection>
            )}
            <AIControls layer={selectedLayer} onUpdate={updateSelected} />
            <ArrangeSection
              layer={selectedLayer}
              onArrange={(action) => onArrange(selectedLayer.id, action)}
              onDuplicate={() => onDuplicate(selectedLayer.id)}
              onDelete={() => onDelete(selectedLayer.id)}
            />
          </>
        ) : activeTab === 'design' ? (
          <DocumentSettings
            design={design}
            onPaletteChange={onPaletteChange}
            onLayoutChange={onLayoutChange}
            onGenerateVariation={onGenerateVariation}
          />
        ) : (
          <AnimationTab />
        )}
      </div>
    </aside>
  )
}

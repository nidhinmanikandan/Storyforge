import { useState } from 'react'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ChevronDown,
  Settings2,
  Shuffle,
  Sparkles,
} from 'lucide-react'
import PanelSection from './ui/PanelSection'
import { illustrations, layouts, paletteKeys, palettes } from '../data/templates'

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

function SelectField({ value, onChange, options, ariaLabel }) {
  return (
    <div className="relative">
      <select
        value={value}
        aria-label={ariaLabel}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-full appearance-none rounded-lg border border-line bg-card px-3 pr-8 text-[12px] text-ink outline-none focus:border-accent"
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
    </div>
  )
}

function TextField({ label, value, onChange, multiline = false }) {
  const Tag = multiline ? 'textarea' : 'input'
  return (
    <div>
      <span className="mb-1.5 block text-[10px] text-faint">{label}</span>
      <Tag
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={multiline ? 3 : undefined}
        className={`w-full rounded-lg border border-line bg-card px-3 text-[12px] text-ink outline-none focus:border-accent ${
          multiline ? 'resize-none py-2 leading-relaxed' : 'h-9'
        }`}
      />
    </div>
  )
}

function DesignTab({ design, updateDesign, onGenerateVariation }) {
  return (
    <>
      <PanelSection title="Content">
        <div className="space-y-3">
          <TextField label="Heading" value={design.title} onChange={(title) => updateDesign({ title })} />
          <TextField
            label="Description"
            value={design.description}
            onChange={(description) => updateDesign({ description })}
            multiline
          />
          <TextField label="Topic" value={design.topic} onChange={(topic) => updateDesign({ topic })} />
          <TextField label="Category" value={design.category} onChange={(category) => updateDesign({ category })} />
        </div>
      </PanelSection>

      <PanelSection title="Template">
        <div className="space-y-4">
          <div>
            <span className="mb-1.5 block text-[10px] text-faint">Layout</span>
            <SelectField
              ariaLabel="Template layout"
              value={design.layout}
              onChange={(layout) =>
                updateDesign({
                  layout,
                  alignment: layout === 'centered' ? 'center' : design.alignment,
                })
              }
              options={layouts}
            />
          </div>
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

      <PanelSection title="Typography">
        <div className="space-y-4">
          <div>
            <span className="mb-1.5 block text-[10px] text-faint">Font family</span>
            <SelectField
              ariaLabel="Font family"
              value={design.fontFamily}
              onChange={(fontFamily) => updateDesign({ fontFamily })}
              options={fonts}
            />
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[10px] text-faint">Heading size</span>
              <span className="text-[11px] text-ink">{design.fontSize}px</span>
            </div>
            <input
              type="range"
              min="72"
              max="180"
              value={design.fontSize}
              onChange={(event) => updateDesign({ fontSize: Number(event.target.value) })}
              className="w-full"
              aria-label="Heading size"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-[10px] text-faint">Font weight</span>
            <SelectField
              ariaLabel="Font weight"
              value={String(design.fontWeight)}
              onChange={(value) => updateDesign({ fontWeight: Number(value) })}
              options={weights.map((item) => ({ value: String(item.value), label: item.label }))}
            />
          </div>

          <div>
            <span className="mb-1.5 block text-[10px] text-faint">Text alignment</span>
            <div className="flex gap-1 rounded-lg border border-line bg-card p-1">
              {alignments.map(({ value, icon: Icon, label }) => (
                <button
                  key={value}
                  type="button"
                  title={label}
                  aria-label={label}
                  onClick={() => updateDesign({ alignment: value })}
                  className={`flex h-7 flex-1 items-center justify-center rounded-md transition-colors ${
                    design.alignment === value
                      ? 'bg-[#353535] text-accent'
                      : 'text-faint hover:text-ink'
                  }`}
                >
                  <Icon size={15} strokeWidth={1.8} />
                </button>
              ))}
            </div>
          </div>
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
                onClick={() => updateDesign({ palette: key })}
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

      <PanelSection title="Illustration">
        <div className="space-y-4">
          <div>
            <span className="mb-1.5 block text-[10px] text-faint">Type</span>
            <SelectField
              ariaLabel="Illustration type"
              value={design.illustration}
              onChange={(illustration) => updateDesign({ illustration, assetId: null, assetSrc: null })}
              options={illustrations}
            />
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[10px] text-faint">Illustration size</span>
              <span className="text-[11px] text-ink">{design.illustrationSize}%</span>
            </div>
            <input
              type="range"
              min="40"
              max="140"
              value={design.illustrationSize}
              onChange={(event) => updateDesign({ illustrationSize: Number(event.target.value) })}
              className="w-full"
              aria-label="Illustration size"
            />
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[10px] text-faint">Illustration opacity</span>
              <span className="text-[11px] text-ink">{design.illustrationOpacity}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={design.illustrationOpacity}
              onChange={(event) => updateDesign({ illustrationOpacity: Number(event.target.value) })}
              className="w-full"
              aria-label="Illustration opacity"
            />
          </div>

          <label className="flex items-center justify-between rounded-lg border border-line bg-card px-3 py-2.5 text-[12px] text-ink">
            <span>Show illustration</span>
            <input
              type="checkbox"
              checked={design.showIllustration}
              onChange={(event) => updateDesign({ showIllustration: event.target.checked })}
              className="h-4 w-4 accent-[#4FFF42]"
            />
          </label>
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
      <div className="mt-8 w-full space-y-2 text-left">
        {['Duration', 'Easing', 'Delay'].map((label) => (
          <div
            key={label}
            className="flex items-center justify-between rounded-lg border border-line bg-card px-3 py-2.5 text-[11px] text-faint"
          >
            {label}
            <span>—</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function PropertiesPanel({ design, updateDesign, onGenerateVariation }) {
  const [activeTab, setActiveTab] = useState('design')

  return (
    <aside className="flex w-[300px] shrink-0 flex-col border-l border-line bg-panel">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-5">
        <h2 className="text-[14px] font-medium tracking-[-0.01em]">Properties</h2>
        <Settings2 size={16} strokeWidth={1.7} className="text-faint" />
      </div>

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

      <div className="min-h-0 flex-1 overflow-y-auto">
        {activeTab === 'design' ? (
          <DesignTab
            design={design}
            updateDesign={updateDesign}
            onGenerateVariation={onGenerateVariation}
          />
        ) : (
          <AnimationTab />
        )}
      </div>
    </aside>
  )
}

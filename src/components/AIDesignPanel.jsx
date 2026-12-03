import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Check, RefreshCw, Sparkles, X } from 'lucide-react'
import {
  AUTOMATION_SETTINGS,
  DESIGN_STYLES,
  DEFAULT_AUTOMATION_SETTINGS,
} from '../data/aiDesignMetadata'
import { requestDesignPlan } from '../utils/aiDesignApi'
import { buildAiDesignContext } from '../utils/aiDesignContext'
import { buildDesignDecisions } from '../utils/aiDesignUtils'

const isDev = import.meta.env.DEV
function devLog(label, details) {
  if (isDev) console.debug(`[ai-design] ${label}`, details)
}

function DecisionRow({ label, value }) {
  return (
    <div className="flex gap-3 text-[11px] leading-relaxed">
      <span className="w-[72px] shrink-0 uppercase tracking-[0.1em] text-faint">{label}</span>
      <span className="min-w-0 flex-1 text-muted">{value}</span>
    </div>
  )
}

export default function AIDesignPanel({ design, uploadedAssets = [], onApply }) {
  const [prompt, setPrompt] = useState('')
  const [style, setStyle] = useState('auto')
  const [settings, setSettings] = useState(DEFAULT_AUTOMATION_SETTINGS)
  const [busy, setBusy] = useState(false)
  const [stage, setStage] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [previous, setPrevious] = useState(null)
  const [variationCount, setVariationCount] = useState(0)

  const contextRef = useRef({ templates: [], assets: [] })
  const requestRef = useRef(0)
  const controllerRef = useRef(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      requestRef.current += 1
      controllerRef.current?.abort()
      controllerRef.current = null
    }
  }, [])

  const isCurrent = useCallback(
    (requestId, controller) =>
      mountedRef.current && requestRef.current === requestId && !controller.signal.aborted,
    [],
  )

  const handleGenerate = useCallback(
    async (variation = false) => {
      const cleanPrompt = prompt.trim()
      if (busy || !cleanPrompt) return

      const requestId = requestRef.current + 1
      requestRef.current = requestId
      controllerRef.current?.abort()
      const controller = new AbortController()
      controllerRef.current = controller

      setBusy(true)
      setStage('Analyzing topic')
      setError('')
      setResult(null)

      try {
        const context = await buildAiDesignContext({
          design,
          uploadedAssets,
          settings,
          prompt: cleanPrompt,
          style,
        })
        if (!isCurrent(requestId, controller)) return
        contextRef.current = { templates: context.templates, assets: context.assets }
        setVariationCount(0)

        const payload = {
          prompt: cleanPrompt,
          style,
          ...context.metadata,
          // The checkbox values come from this panel, not from context defaults.
          settings,
          previous: variation && previous ? previous : context.metadata.previous,
        }

        devLog('request payload', {
          prompt: cleanPrompt.slice(0, 120),
          style,
          settings,
          templates: payload.templates.map((template) => template.id),
          assets: payload.assets.map((asset) => asset.id),
          palettes: payload.palettes.map((palette) => palette.id),
          previous: payload.previous,
        })

        const plan = await requestDesignPlan(payload, controller.signal, (nextStage) => {
          if (isCurrent(requestId, controller)) setStage(nextStage)
        })
        if (!isCurrent(requestId, controller)) return

        devLog('validated plan', {
          templateId: plan.templateId || null,
          paletteId: plan.paletteId || null,
          assetAssignments: plan.assetAssignments || [],
          contentApplied: Boolean(plan.content),
          typographyApplied: Boolean(plan.typography),
        })

        setStage('Applying design')
        if (!isCurrent(requestId, controller)) return

        const applied = onApply?.({
          plan,
          settings,
          style,
          prompt: cleanPrompt,
          templates: context.templates,
          assets: context.assets,
          variationSeed: 0,
          previousComposition: null,
        })

        if (!isCurrent(requestId, controller)) return
        const resultPayload = applied || { summary: {}, warnings: [] }
        devLog('applied result', {
          summary: resultPayload.summary,
          warnings: resultPayload.warnings,
        })
        setResult({ ...resultPayload, plan })
        setPrevious({
          templateId: resultPayload.summary?.templateId || null,
          paletteId: resultPayload.summary?.paletteId || null,
          assetIds: resultPayload.summary?.assetIds || [],
        })
      } catch (err) {
        if (!isCurrent(requestId, controller)) return
        devLog('request failed', { message: err?.message || String(err) })
        setError(err?.message || 'Could not create a design plan. Please try again.')
      } finally {
        if (requestId === requestRef.current && mountedRef.current) {
          controllerRef.current = null
          setBusy(false)
          setStage('')
        }
      }
    },
    [busy, design, isCurrent, onApply, previous, prompt, settings, style, uploadedAssets],
  )

  const handleCancel = () => {
    requestRef.current += 1
    controllerRef.current?.abort()
    controllerRef.current = null
    setBusy(false)
    setStage('')
    setError('')
  }

  // Purely visual variations reuse the existing plan and content locally, so
  // no additional Gemini request is needed.
  const handleLocalVariation = useCallback(() => {
    if (!result?.plan || busy) return
    const nextSeed = variationCount + 1
    const applied = onApply?.({
      plan: result.plan,
      settings,
      style,
      prompt: prompt.trim(),
      templates: contextRef.current.templates,
      assets: contextRef.current.assets,
      variationSeed: nextSeed,
      previousComposition: result.summary?.appliedComposition || null,
    })
    if (!applied) return
    setVariationCount(nextSeed)
    setResult({ ...applied, plan: result.plan })
    setPrevious({
      templateId: applied.summary?.templateId || null,
      paletteId: applied.summary?.paletteId || null,
      assetIds: applied.summary?.assetIds || [],
    })
  }, [busy, onApply, prompt, result, settings, style, variationCount])

  const summary = result?.summary || {}
  const warnings = result?.warnings || []
  const unmetRequirements = summary.unmetRequirements || []
  const decisions = buildDesignDecisions(summary, result?.plan, prompt)

  const inputClass =
    'h-9 w-full appearance-none rounded-lg border border-line bg-card px-3 text-[12px] text-ink outline-none focus:border-accent disabled:cursor-not-allowed disabled:opacity-50'

  return (
    <aside className="flex w-[320px] shrink-0 flex-col border-r border-line bg-panel">
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-4">
        <Sparkles size={16} strokeWidth={1.7} className="text-accent" />
        <h2 className="text-[14px] font-medium tracking-[-0.01em]">AI Design</h2>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <p className="text-[11px] leading-relaxed text-faint">
          Describe a topic and let AI assemble an editable poster from your templates, assets and
          palettes.
        </p>

        <label className="mt-4 block">
          <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-faint">
            Topic or prompt
          </span>
          <textarea
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="e.g. World Environment Day"
            maxLength={500}
            rows={5}
            disabled={busy}
            className="w-full resize-none rounded-lg border border-line bg-card px-3 py-2.5 text-[12px] leading-relaxed text-ink outline-none placeholder:text-faint focus:border-accent disabled:opacity-50"
          />
        </label>

        <label className="mt-3 block">
          <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-faint">
            Design style
          </span>
          <select
            value={style}
            onChange={(event) => setStyle(event.target.value)}
            disabled={busy}
            className={inputClass}
          >
            {DESIGN_STYLES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <div className="mt-5">
          <span className="mb-2 block text-[10px] uppercase tracking-[0.16em] text-faint">
            Automation settings
          </span>
          <div className="space-y-1.5">
            {AUTOMATION_SETTINGS.map((setting) => (
              <label
                key={setting.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-line bg-card px-3 py-2"
              >
                <span className="text-[11px] leading-snug text-muted">{setting.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings[setting.id])}
                  disabled={busy}
                  onChange={(event) =>
                    setSettings((current) => ({ ...current, [setting.id]: event.target.checked }))
                  }
                  className="h-4 w-4 shrink-0 accent-[var(--color-accent)]"
                />
              </label>
            ))}
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-faint">
            Disabled settings keep the current text, template, assets, palette or typography.
          </p>
        </div>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={() => handleGenerate(false)}
            disabled={busy || !prompt.trim()}
            className="flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-accent text-[12px] font-medium text-black transition-[filter] hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles size={14} strokeWidth={1.8} />
            Generate Design
          </button>
          {busy && (
            <button
              type="button"
              onClick={handleCancel}
              className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-line bg-card px-3 text-[11px] text-muted transition-colors hover:text-ink"
            >
              <X size={13} strokeWidth={1.8} />
              Cancel
            </button>
          )}
        </div>

        {busy && (
          <div
            role="status"
            aria-live="polite"
            className="mt-3 flex items-center gap-2 rounded-lg border border-line bg-card px-3 py-2 text-[11px] text-muted"
          >
            <RefreshCw size={13} strokeWidth={1.8} className="animate-spin text-accent" />
            {stage || 'Analyzing topic'}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-lg border border-line bg-card px-3 py-2.5"
          >
            <AlertTriangle size={14} strokeWidth={1.8} className="mt-0.5 shrink-0 text-[#f0a35e]" />
            <p className="min-w-0 flex-1 text-[11px] leading-relaxed text-ink">{error}</p>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => setError('')}
              className="shrink-0 rounded p-0.5 text-faint hover:text-ink"
            >
              <X size={13} strokeWidth={1.8} />
            </button>
          </div>
        )}

        {result && (
          <section className="mt-4 rounded-lg border border-line bg-card px-3 py-3">
            <div className="flex items-center gap-2">
              <Check size={14} strokeWidth={1.8} className="text-accent" />
              <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink">
                Design decisions
              </h3>
            </div>
            <div className="mt-3 space-y-2">
              {decisions.length ? (
                decisions.map((decision) => (
                  <DecisionRow key={decision.label} label={decision.label} value={decision.value} />
                ))
              ) : (
                <p className="text-[11px] text-faint">No design properties were changed.</p>
              )}
            </div>
            {summary.reasoning && (
              <p className="mt-3 border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
                {summary.reasoning}
              </p>
            )}
            {unmetRequirements.length > 0 && (
              <div className="mt-3 space-y-1.5 border-t border-line pt-3">
                <p className="text-[10px] uppercase tracking-[0.12em] text-[#f0a35e]">
                  Unmet requirements
                </p>
                {unmetRequirements.map((requirement) => (
                  <p key={requirement} className="text-[10px] leading-relaxed text-[#f0a35e]">
                    {requirement}
                  </p>
                ))}
              </div>
            )}
            {warnings.length > 0 && (
              <div className="mt-3 space-y-1.5 border-t border-line pt-3">
                {warnings.map((warning) => (
                  <p key={warning} className="text-[10px] leading-relaxed text-[#f0a35e]">
                    {warning}
                  </p>
                ))}
              </div>
            )}
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={handleLocalVariation}
                disabled={busy || !result?.plan?.content}
                className="flex h-9 flex-1 items-center justify-center gap-2 rounded-lg border border-accent bg-panel text-[11px] text-accent transition-colors hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw size={13} strokeWidth={1.8} />
                Another composition
              </button>
              <button
                type="button"
                onClick={() => handleGenerate(true)}
                disabled={busy || !prompt.trim()}
                className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-line bg-panel px-2.5 text-[10px] text-muted transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
              >
                New content
              </button>
            </div>
          </section>
        )}
      </div>
    </aside>
  )
}

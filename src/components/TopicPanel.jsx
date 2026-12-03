import { LoaderCircle, Sparkles } from 'lucide-react'

const suggestions = ['Product launch', 'Travel diary', 'Daily motivation']

export default function TopicPanel({ topic, onTopicChange, onGenerate, isGenerating, error, design }) {
  return (
    <aside className="flex w-[292px] shrink-0 flex-col border-r border-line bg-panel">
      <div className="border-b border-line px-5 py-4">
        <h2 className="text-[14px] font-medium tracking-[-0.01em]">Create</h2>
        <p className="mt-1 text-[12px] text-faint">
          Turn any idea into a visual story.
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
        <label
          htmlFor="story-topic"
          className="mb-2.5 block text-[10px] font-medium uppercase tracking-[0.18em] text-faint"
        >
          Topic
        </label>
        <textarea
          id="story-topic"
          value={topic}
          onChange={(event) => onTopicChange(event.target.value)}
          placeholder="What do you want to create a story about?"
          rows={5}
          className="w-full resize-none rounded-xl border border-line bg-card px-3.5 py-3 text-[13px] leading-relaxed text-ink outline-none transition-colors placeholder:text-faint focus:border-accent"
        />

        <div className="mt-3 flex flex-wrap gap-1.5">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => onTopicChange(suggestion)}
              className="rounded-full border border-line bg-card px-2.5 py-1 text-[10px] text-muted transition-colors hover:border-accent hover:text-accent"
            >
              {suggestion}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onGenerate}
          disabled={isGenerating}
          className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-accent text-[13px] font-medium text-white transition-[filter] hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isGenerating ? (
            <>
              <LoaderCircle size={16} className="animate-spin" strokeWidth={2.2} />
              Generating…
            </>
          ) : (
            <>
              <Sparkles size={16} strokeWidth={2} />
              Generate Story
            </>
          )}
        </button>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-line bg-card px-3 py-2 text-[11px] leading-relaxed text-ink"
          >
            Error: {error}
          </p>
        )}

        <div className="mt-8">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[10px] font-medium uppercase tracking-[0.18em] text-faint">
              Recent
            </h3>
            <span className="text-[10px] text-faint">01</span>
          </div>
          <div className="flex items-center gap-3 rounded-lg border border-line bg-card p-3">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
            <div className="min-w-0">
              <p className="truncate text-[12px] text-ink">
                {design.topic || 'Untitled story'}
              </p>
              <p className="mt-0.5 text-[10px] text-faint">
                Instagram Story · 9:16
              </p>
            </div>
          </div>
          <p className="mt-4 text-[11px] leading-relaxed text-faint">
            Tip: describe the mood and audience for a more focused story.
          </p>
        </div>
      </div>
    </aside>
  )
}

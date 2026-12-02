import { ChevronDown, Download, Eye, Sparkles } from 'lucide-react'

export default function TopNavbar({ onPreview, onExport }) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-line bg-nav px-4">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-black">
          <Sparkles size={16} strokeWidth={2.2} />
        </div>
        <span className="text-[15px] font-medium tracking-[-0.02em]">
          StoryStudio
        </span>
        <span className="mx-1 hidden h-5 w-px bg-line sm:block" />
        <button
          type="button"
          className="hidden items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] text-muted transition-colors hover:bg-card hover:text-ink sm:flex"
        >
          Untitled Story
          <ChevronDown size={14} />
        </button>
      </div>

      <div className="flex items-center gap-2">
        <span className="mr-3 hidden items-center gap-2 text-xs text-faint lg:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-accent" />
          All changes saved
        </span>
        <button
          type="button"
          onClick={onPreview}
          className="flex h-9 items-center gap-2 rounded-lg border border-line bg-card px-3 text-[13px] text-ink transition-colors hover:border-[#4a4a4a] hover:bg-[#303030]"
        >
          <Eye size={15} strokeWidth={1.8} />
          Preview
        </button>
        <button
          type="button"
          onClick={onExport}
          className="flex h-9 items-center gap-2 rounded-lg bg-accent px-4 text-[13px] font-medium text-black transition-[filter] hover:brightness-95"
        >
          <Download size={15} strokeWidth={2} />
          Export
        </button>
      </div>
    </header>
  )
}

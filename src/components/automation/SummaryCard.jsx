export default function SummaryCard({ icon: Icon, label, value, description }) {
  return (
    <article className="relative overflow-hidden rounded-2xl border border-line bg-panel p-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-7 -top-7 h-24 w-24 rounded-full bg-accent/[0.06] blur-2xl"
      />
      <div className="relative flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-faint">{label}</p>
          <p className="mt-4 text-[2rem] font-medium leading-none tracking-[-0.05em] text-ink">
            {value}
          </p>
        </div>
        <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-card text-muted">
          <Icon size={17} strokeWidth={1.8} />
        </span>
      </div>
      <p className="relative mt-4 text-[12px] leading-5 text-muted">{description}</p>
    </article>
  )
}

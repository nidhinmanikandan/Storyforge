export default function PanelSection({ title, action, children }) {
  return (
    <section className="border-b border-line px-5 py-5 last:border-b-0">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted">
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  )
}

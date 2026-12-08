export function SetupNotice({ title, message }: { title: string; message: string }) {
  return (
    <div className="panel mt-10 p-6">
      <p className="label">not configured</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tightish">{title}</h1>
      <p className="mt-3 max-w-xl font-mono text-[12px] leading-relaxed text-muted">{message}</p>
      <p className="mt-4 font-mono text-[11px] text-muted">
        Expected env: MONGODB_URI, MONGODB_DB, SOLVER_URL. Seed with <span className="text-ink">npm run seed</span>.
      </p>
    </div>
  )
}

import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="panel mt-10 flex flex-col items-start gap-3 p-6">
      <p className="label">404</p>
      <h1 className="text-2xl font-semibold tracking-tightish">Nothing at that address</h1>
      <p className="max-w-md font-mono text-[12px] leading-relaxed text-muted">
        The route, order or tracking code you asked for is not in the database.
      </p>
      <Link href="/" className="btn mt-2">
        dispatch board
      </Link>
    </div>
  )
}

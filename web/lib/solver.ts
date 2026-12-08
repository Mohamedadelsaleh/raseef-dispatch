import type { SolverRequest, SolverResult } from '@/lib/types'

export type SolverOutcome =
  | { ok: true; result: SolverResult; url: string; ms: number }
  | { ok: false; error: string; url: string | null }

export function solverUrl(): string | null {
  const raw = process.env.SOLVER_URL?.trim()
  if (!raw) return null
  return raw.replace(/\/$/, '')
}

export async function callSolver(
  request: SolverRequest,
  opts: { timeoutMs?: number } = {},
): Promise<SolverOutcome> {
  const url = solverUrl()
  if (!url) return { ok: false, error: 'SOLVER_URL is not configured on this deployment', url: null }
  const started = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 9000)
  try {
    const res = await fetch(`${url}/solve`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
      signal: controller.signal,
      cache: 'no-store',
    })
    if (!res.ok) {
      const detail = await res.text().catch(() => '')
      return { ok: false, error: `solver responded ${res.status} ${detail.slice(0, 180)}`, url }
    }
    const result = (await res.json()) as SolverResult
    if (!Array.isArray(result.sequence)) {
      return { ok: false, error: 'solver returned an unexpected payload', url }
    }
    return { ok: true, result, url, ms: Date.now() - started }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return {
      ok: false,
      error: message.includes('abort') ? 'solver timed out' : `solver unreachable: ${message}`,
      url,
    }
  } finally {
    clearTimeout(timer)
  }
}

export async function solverHealth(): Promise<{ ok: boolean; detail: string; url: string | null }> {
  const url = solverUrl()
  if (!url) return { ok: false, detail: 'SOLVER_URL not set', url: null }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 6000)
  try {
    const res = await fetch(`${url}/health`, { signal: controller.signal, cache: 'no-store' })
    if (!res.ok) return { ok: false, detail: `HTTP ${res.status}`, url }
    const body = (await res.json()) as { ok?: boolean; solver?: string; version?: string }
    return {
      ok: Boolean(body.ok),
      detail: `${body.solver ?? 'python'} ${body.version ?? ''}`.trim(),
      url,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return { ok: false, detail: message.includes('abort') ? 'health check timed out' : message, url }
  } finally {
    clearTimeout(timer)
  }
}

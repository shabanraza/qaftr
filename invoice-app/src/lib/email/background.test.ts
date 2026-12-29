import { describe, expect, it, vi } from 'vitest'

import { runInBackground } from './background'

vi.mock('./worker-context', () => ({ workerContext: vi.fn().mockResolvedValue({}) }))

describe('runInBackground', () => {
  it("hands the promise to the Worker's waitUntil without waiting for it", async () => {
    const waitUntil = vi.fn()
    let settled = false
    const work = new Promise<void>((r) => setTimeout(() => ((settled = true), r()), 50))
    await runInBackground(work, async () => ({ waitUntil }))
    expect(waitUntil).toHaveBeenCalledWith(work)
    expect(settled).toBe(false)
  })

  it('does not throw when waitUntil is unavailable', async () => {
    await expect(runInBackground(Promise.resolve(), async () => ({}))).resolves.toBeUndefined()
    await expect(
      runInBackground(Promise.resolve(), async () => {
        throw new Error('no cloudflare:workers')
      }),
    ).resolves.toBeUndefined()
  })
})

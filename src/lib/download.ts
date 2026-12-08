// Save a generated file. Inside a claude.ai artifact the page's own downloads are blocked,
// so use the platform's `downloads` capability there; elsewhere use a normal browser download.

type Downloads = { save(req: { filename: string; data: Blob }): Promise<{ status: string }> }
type ClaudeRuntime = { use(name: 'downloads'): Promise<Downloads | null> }

const runtime = (globalThis as { claude?: ClaudeRuntime }).claude
/** Resolved once, early, so the click handler doesn't wait. null = not inside an artifact or not granted. */
const downloadsPromise: Promise<Downloads | null> =
  typeof runtime?.use === 'function' ? runtime.use('downloads').catch(() => null) : Promise.resolve(null)
let downloads: Downloads | null | undefined
downloadsPromise.then((d) => (downloads = d))

export const insideArtifact = typeof runtime?.use === 'function'

/** Returns a short message for the UI ('' on success). */
export async function saveFile(filename: string, blob: Blob): Promise<string> {
  const d = downloads === undefined ? await downloadsPromise : downloads
  if (d) {
    try {
      await d.save({ filename, data: blob })
      return ''
    } catch (e) {
      const code = (e as { code?: string }).code
      if (code === 'declined') return 'Download cancelled.'
      if (code === 'rate_limited') return 'A download prompt is already open. Try again in a moment.'
      if (code === 'host_unavailable') return 'This app cannot save files here. Open the page in a browser or on a computer.'
      return 'Download is not available here.'
    }
  }
  if (insideArtifact) return 'Download is not available here.'
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return ''
}

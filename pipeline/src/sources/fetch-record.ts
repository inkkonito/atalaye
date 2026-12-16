import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const HOST = 'https://data.datatourisme.fr/'
const PAUSE_MS = 250

/** Reads one public DATAtourisme record as JSON-LD: one at a time, cached on disk. */
export async function fetchRecord(uri: string, cacheDir: string, refresh: boolean): Promise<unknown> {
  if (!uri.startsWith(HOST)) throw new Error(`Not a DATAtourisme record: ${uri}`)
  const file = path.join(cacheDir, `${uri.slice(HOST.length).replace(/[^\w-]/g, '_')}.json`)
  if (!refresh && existsSync(file)) return JSON.parse(await readFile(file, 'utf8'))
  await sleep(PAUSE_MS)
  const response = await fetch(`${uri}?format=jsonld`, { signal: AbortSignal.timeout(30_000) })
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${uri}`)
  const json: unknown = await response.json()
  await mkdir(cacheDir, { recursive: true })
  await writeFile(file, JSON.stringify(json))
  return json
}

import { createReadStream, existsSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parse } from 'csv-parse'
import { z } from 'zod'

/** Stable data.gouv.fr link; it redirects to the latest dated file. */
export const CSV_URL = 'https://www.data.gouv.fr/api/1/datasets/r/734a4e86-d571-48f6-bdc0-596914066606'

const CsvRow = z.object({
  Nom_du_POI: z.string().min(1),
  Categories_de_POI: z.string(),
  Latitude: z.coerce.number(),
  Longitude: z.coerce.number(),
  Adresse_postale: z.string(),
  Code_postal_et_commune: z.string(),
  Periodes_regroupees: z.string(),
  Createur_de_la_donnee: z.string(),
  Date_de_mise_a_jour: z.string(),
  Contacts_du_POI: z.string(),
  Description: z.string(),
  URI_ID_du_POI: z.url(),
})
export type CsvRow = z.infer<typeof CsvRow>

const Meta = z.object({ resolvedUrl: z.string(), downloadedAt: z.string(), bytes: z.number() })
export type CsvMeta = z.infer<typeof Meta>

export async function downloadCsv(cacheDir: string, maxAgeMs: number): Promise<{ file: string; meta: CsvMeta }> {
  const file = path.join(cacheDir, 'datatourisme-reg-naq.csv')
  const metaFile = `${file}.meta.json`
  if (existsSync(file) && existsSync(metaFile)) {
    const meta = Meta.parse(JSON.parse(await readFile(metaFile, 'utf8')))
    if (Date.now() - Date.parse(meta.downloadedAt) < maxAgeMs) return { file, meta }
  }
  const response = await fetch(CSV_URL)
  if (!response.ok) throw new Error(`CSV download failed: HTTP ${response.status}`)
  const body = Buffer.from(await response.arrayBuffer())
  const meta: CsvMeta = { resolvedUrl: response.url, downloadedAt: new Date().toISOString(), bytes: body.length }
  await mkdir(cacheDir, { recursive: true })
  await writeFile(`${file}.part`, body)
  await rename(`${file}.part`, file)
  await writeFile(metaFile, JSON.stringify(meta, null, 2))
  return { file, meta }
}

/** Streams the file. A missing column stops the run; a single bad row is reported and skipped. */
export async function readCsv(
  file: string,
  onRow: (row: CsvRow, rawLine: string) => void,
): Promise<{ total: number; invalid: string[] }> {
  let total = 0
  const invalid: string[] = []
  const parser = createReadStream(file).pipe(
    parse({
      bom: true,
      raw: true,
      columns: (header: string[]) => {
        const missing = Object.keys(CsvRow.shape).filter((name) => !header.includes(name))
        if (missing.length) throw new Error(`The CSV format changed, missing columns: ${missing.join(', ')}`)
        return header
      },
    }),
  )
  for await (const { record, raw } of parser as AsyncIterable<{ record: unknown; raw: string }>) {
    total++
    const parsed = CsvRow.safeParse(record)
    if (parsed.success) onRow(parsed.data, raw.trimEnd())
    else invalid.push(`record ${total}: ${parsed.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`)
  }
  return { total, invalid }
}

const CORE = 'https://www.datatourisme.fr/ontology/core#'
/** "…core#Concert|http://schema.org/Event" becomes ["Concert"]: the schema.org types repeat the others. */
export function coreTypes(raw: string): string[] {
  return raw.split('|').filter((t) => t.startsWith(CORE)).map((t) => t.slice(CORE.length))
}

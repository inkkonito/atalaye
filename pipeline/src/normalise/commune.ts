/**
 * The CSV has no INSEE code, only "postcode#commune" ("64200#Biarritz").
 * Do not match the INSEE codes against it: 64122 is Biarritz's INSEE code but
 * Urrugne's postcode. Postcode 64200 also covers Arcangues and Bassussarry, so
 * the commune name decides, and the postcode only confirms the département.
 */
export function communeLookup(communes: Record<string, string>, departement: string): (raw: string) => string | null {
  const byName = new Map(Object.entries(communes).map(([insee, name]) => [name.toLowerCase(), insee]))
  return (raw) => {
    const [postcode = '', name = ''] = raw.split('#')
    if (!postcode.startsWith(departement)) return null
    return byName.get(name.trim().toLowerCase()) ?? null
  }
}

/** Fixed list used by the M0 report. The pipeline reads territories/*.yaml instead. */
export const TERRITORY = { '64102': 'Bayonne', '64024': 'Anglet', '64122': 'Biarritz' } as const
export type Insee = keyof typeof TERRITORY
const lookup = communeLookup(TERRITORY, '64')
export const inseeFromCommune = (raw: string) => lookup(raw) as Insee | null

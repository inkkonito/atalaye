import { afterEach, describe, expect, it, vi } from 'vitest'
import { exclusion } from '../src/exclude/exclude.ts'
import { parseApiEvent, readApi } from '../src/sources/datatourisme-api.ts'
import { countUpcoming, isBroken } from '../src/sources/event-source.ts'

const TOWNS = { '64102': 'Bayonne', '64024': 'Anglet', '64122': 'Biarritz' }
/** Trimmed from a real answer of 17 December 2026. */
const concert = {
  uri: 'https://data.datatourisme.fr/23/123023b2-05bd-391a-9a00-c73489a14ca7',
  label: { '@fr': 'Candlelight - Les classiques de Noël' },
  type: ['CulturalEvent', 'Concert', 'EntertainmentAndEvent'],
  isLocatedAt: [{ geo: { latitude: 43.483537, longitude: -1.5595019 }, address: [{ hasAddressCity: { insee: '64122' }, streetAddress: ['1 Avenue Édouard VII', 'Théâtre du Casino Municipal'] }] }],
  takesPlaceAt: [{ startDate: '2026-12-19', endDate: '2026-12-19', startTime: '19:00' }],
  hasBeenCreatedBy: { legalName: 'OT Biarritz' },
}
const at = (...streetAddress: string[]) => ({ ...concert, isLocatedAt: [{ ...concert.isLocatedAt[0], address: [{ hasAddressCity: { insee: '64122' }, streetAddress }] }] })
const page = (objects: unknown[], next?: string, total = objects.length) => Response.json({ objects, meta: { total, next } })
afterEach(() => { vi.unstubAllGlobals() })

describe('parseApiEvent', () => {
  it('reads place, dates and hours', () => {
    const parsed = parseApiEvent(concert, TOWNS)
    expect(parsed?.event).toMatchObject({ insee: '64122', address: 'Théâtre du Casino Municipal, 1 Avenue Édouard VII', ranges: [{ start: '2026-12-19', end: '2026-12-19' }] })
    expect(parsed?.sessions).toEqual([{ startDate: '2026-12-19', endDate: '2026-12-19', startTime: '19:00', endTime: null, timeQuality: 'end_assumed' }])
  })
  it('ignores another town', () => expect(parseApiEvent(concert, { '64102': 'Bayonne' })).toBeNull())
  it('keeps a tour "in town" off the map, whatever the order of the address lines', () => {
    for (const lines of [['12 Avenue Edouard VII', 'Dans la ville'], ['Dans la ville', '12 Avenue Edouard VII']]) {
      expect(exclusion('Tournée', ['Parade'], parseApiEvent(at(...lines), TOWNS)?.event.address ?? '', false)).toBe('no_single_place')
    }
  })
  it('refuses an impossible date', () => expect(() => parseApiEvent({ ...concert, takesPlaceAt: [{ startDate: '2026-02-31' }] }, TOWNS)).toThrow('impossible date'))
})

describe('readApi', () => {
  it('follows the pages and sends the key in a header, never in the address', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(page([concert], 'https://api.datatourisme.fr/v1/entertainmentAndEvent?page=2', 2))
      .mockResolvedValueOnce(page([{ ...concert, uri: `${concert.uri}2` }], undefined, 2))
    vi.stubGlobal('fetch', fetch)
    const source = await readApi('secret', TOWNS)
    expect(source.events).toHaveLength(2)
    expect(countUpcoming(source, '2026-12-19')).toBe(2)
    expect(fetch.mock.calls.every(([url, init]) => !String(url).includes('secret') && new Headers(init?.headers).get('X-API-Key') === 'secret')).toBe(true)
  })
  it('never sends the key to another host', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(page([concert], 'https://example.org/next', 2))
    vi.stubGlobal('fetch', fetch)
    await expect(readApi('secret', TOWNS)).rejects.toThrow('Unexpected API host')
    expect(fetch).toHaveBeenCalledTimes(1)
  })
  it('stops at once on a refused key, and does not print it', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response('', { status: 401 }))
    vi.stubGlobal('fetch', fetch)
    await expect(readApi('secret', TOWNS)).rejects.toThrow(/^DATAtourisme API: HTTP 401$/)
    expect(fetch).toHaveBeenCalledTimes(1)
  })
  it('tries again when the server is down', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof globalThis.fetch>().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(new Response('', { status: 503 })).mockResolvedValueOnce(page([concert])))
    expect((await readApi('secret', TOWNS, 1)).events).toHaveLength(1)
  })
  it('refuses an incomplete answer, or one whose format changed', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(page([concert], undefined, 5)))
    await expect(readApi('secret', TOWNS)).rejects.toThrow('1 events received out of 5')
    vi.stubGlobal('fetch', vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(page([{ name: 'new format' }])))
    await expect(readApi('secret', TOWNS)).rejects.toThrow('rejected')
  })
})

it('calls a feed broken when it is empty or lost more than half of its events', () => {
  expect([isBroken(0, undefined), isBroken(300, 646), isBroken(640, 646), isBroken(10, undefined)]).toEqual([true, true, false, false])
})

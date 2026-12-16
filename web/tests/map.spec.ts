import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import type { DayFile, Gathering, Meta } from '../../pipeline/src/model.ts'

/** Fixed data: the tests must not depend on what is on tonight. */
const base = (over: Partial<Gathering>): Gathering => ({
  id: 'match-0001', title: 'Aviron Bayonnais – USA Perpignan', category: 'sport',
  venue: { name: 'Stade Jean Dauger', lat: 43.48545, lng: -1.4794, insee: '64102', venueId: 'jean-dauger' },
  start: '2026-12-19T16:35:00+01:00', end: '2026-12-19T18:35:00+01:00', timeQuality: 'end_assumed',
  crowd: { low: 6800, high: 13000, confidence: 'medium', method: 'capacity', reasons: [{ fr: 'Environ 13 571 places.', en: 'About 13,571 places.' }] },
  status: 'scheduled', sources: [{ name: 'lnr.fr', url: 'https://top14.lnr.fr/', licence: 'x', fetchedAt: '2026-12-19T03:00:00Z' }], ...over,
})
const weak = { low: 10, high: 60, confidence: 'low', method: 'category_default', reasons: [{ fr: 'Capacité inconnue.', en: 'Unknown capacity.' }] } as const
const saturday: Gathering[] = [
  base({}),
  base({ id: 'visit-0001', title: 'Visite guidée', category: 'other', crowd: { ...weak, reasons: [...weak.reasons] }, venue: { name: 'Place des Basques', lat: 43.4945, lng: -1.479, insee: '64102' } }),
  base({ id: 'noel-0001', title: 'Marché de Noël <b>franco-allemand</b>', category: 'market', timeQuality: 'date_only', start: '2026-12-19T00:00:00+01:00', end: '2026-12-19T23:59:00+01:00', crowd: { ...weak, low: 100, high: 600, reasons: [...weak.reasons] }, venue: { name: 'Anglet', lat: 43.484, lng: -1.516, insee: '64024' } }),
]
const file = (list: Gathering[]): DayFile => ({
  type: 'FeatureCollection',
  features: list.map((g) => ({ type: 'Feature', id: g.id, geometry: { type: 'Point', coordinates: [g.venue.lng, g.venue.lat] }, properties: g })),
})
const meta: Meta = {
  generatedAt: '2026-12-19T03:00:00.000Z', hiddenBelow: 50, sourceEvents: 600, dropped: {},
  territory: { id: 'pays-basque', name: { fr: 'Côte basque', en: 'Basque coast' }, center: [-1.517, 43.487], zoom: 12, timezone: 'Europe/Paris' },
  days: [{ date: '2026-12-19', total: 3, shown: 2 }, { date: '2026-12-20', total: 0, shown: 0 }],
  attribution: [{ name: 'DATAtourisme', url: 'https://www.datatourisme.fr/', licence: 'Licence Ouverte 2.0', updatedAt: '2026-12-19T03:00:00.000Z' }],
}

async function open(page: Page, at = '2026-12-19T17:00:00+01:00', url = '/') {
  await page.clock.setFixedTime(new Date(at))
  await page.route('**/data/meta.json', (r) => r.fulfill({ json: meta }))
  await page.route('**/data/2026-12-19.geojson', (r) => r.fulfill({ json: file(saturday) }))
  await page.route('**/data/2026-12-20.geojson', (r) => r.fulfill({ json: file([]) }))
  await page.goto(url)
}
const row = (page: Page, name: RegExp) => page.getByRole('listitem').getByRole('button', { name })

test('opens on today, hides small events, and the card explains the estimate', async ({ page }) => {
  await open(page)
  await expect(page.getByRole('heading', { name: '2 rassemblements' })).toBeVisible()
  await expect(row(page, /Visite guidée/)).toHaveCount(0)
  await expect(row(page, /Perpignan/)).toContainText('En cours')
  await row(page, /Perpignan/).click()
  await expect(page.getByRole('heading', { name: 'Aviron Bayonnais – USA Perpignan' })).toBeFocused()
  await expect(page.getByText(/Entre 6.800 et 13.000 personnes/)).toBeVisible()
  await expect(page.getByText('Environ 13 571 places.')).toBeVisible()
  await expect(page.getByText('Fin supposée')).toBeVisible()
  await expect(page.getByRole('link', { name: 'lnr.fr' })).toHaveAttribute('href', 'https://top14.lnr.fr/')
  await page.keyboard.press('Escape')
  await expect(row(page, /Perpignan/)).toBeFocused()
})

test('small events appear on request; events without hours are listed apart', async ({ page }) => {
  await open(page)
  await page.getByLabel(/Montrer les petits/).check()
  await expect(row(page, /Visite guidée/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Horaires non communiqués' })).toBeVisible()
  // Event text is untrusted: markup must show as text.
  await expect(row(page, /<b>franco-allemand<\/b>/)).toBeVisible()
})

test('another day, English, and an empty day', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'English' }).click()
  await page.getByRole('button', { name: /Sunday.* 20 December/ }).click()
  await expect(page.getByText(/Nothing above 50 people/)).toBeVisible()
  await expect(page).toHaveURL(/lang=en&jour=2026-12-20/)
})

test('old data is announced, and a failed load can be retried', async ({ page }) => {
  await open(page, '2026-12-20T20:00:00+01:00')
  await expect(page.getByRole('alert')).toContainText('Données anciennes')
  await page.unroute('**/data/meta.json')
  await page.route('**/data/meta.json', (r) => r.fulfill({ status: 500 }))
  await page.reload()
  await expect(page.getByRole('button', { name: 'Réessayer' })).toBeVisible()
})

test('tapping a circle opens its card, and the page does not scroll', async ({ page }) => {
  const style = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#e4ecf2' } }] }
  await page.route('https://data.geopf.fr/**', (r) => r.fulfill({ json: style }))
  await open(page, undefined, '/?e=match-0001')
  await expect(page.getByRole('heading', { name: /Perpignan/ })).toBeVisible()
  await page.waitForTimeout(1500)
  await page.getByRole('button', { name: 'Fermer' }).click()
  const box = await page.locator('canvas').boundingBox()
  if (!box) throw new Error('no map')
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.getByRole('heading', { name: /Perpignan/ })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0)
})

if (process.env['SHOTS']) {
  const real = (name: string) => JSON.parse(readFileSync(`web/public/data/${name}`, 'utf8')) as unknown
  test('screenshots with real data', async ({ page }, info) => {
    real('meta.json')
    const errors: string[] = []
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    await page.goto('/?jour=2026-12-19')
    await page.waitForTimeout(6000)
    await page.screenshot({ path: `${process.env['SHOTS']}/${info.project.name}-list.png` })
    await row(page, /Perpignan/).click()
    await page.waitForTimeout(3000)
    await page.screenshot({ path: `${process.env['SHOTS']}/${info.project.name}-card.png` })
    console.log(info.project.name, errors)
  })
}

import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import type { DayFile, Gathering, LivelyFile, Meta } from '../../pipeline/src/model.ts'

/** Fixed data: the tests must not depend on what is on tonight. */
const base = (over: Partial<Gathering>): Gathering => ({
  id: 'match-0001', title: 'Aviron Bayonnais – USA Perpignan', category: 'sport',
  venue: { name: 'Stade Jean Dauger', lat: 43.48545, lng: -1.4794, insee: '64102', venueId: 'jean-dauger', zone: [[[[-1.4802, 43.4849], [-1.4786, 43.4849], [-1.4786, 43.486], [-1.4802, 43.486], [-1.4802, 43.4849]]]] },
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
const friday: Gathering[] = [base({
  id: 'party-0001', title: 'Nuit au casino', category: 'party', start: '2026-12-18T21:00:00+01:00', end: '2026-12-19T03:00:00+01:00', timeQuality: 'exact',
  venue: { name: 'Casino municipal', lat: 43.4835, lng: -1.559, insee: '64122' }, crowd: { low: 350, high: 650, confidence: 'medium', method: 'capacity', reasons: [{ fr: 'x', en: 'x' }] },
})]
const file = (list: Gathering[]): DayFile => ({
  type: 'FeatureCollection',
  features: list.map((g) => ({ type: 'Feature', id: g.id, geometry: { type: 'Point', coordinates: [g.venue.lng, g.venue.lat] }, properties: g })),
})
const lively: LivelyFile = {
  type: 'FeatureCollection', licence: 'ODbL',
  features: [{
    type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: [[[[-1.475, 43.489], [-1.472, 43.489], [-1.472, 43.492], [-1.475, 43.489]]]] },
    properties: { id: 'petit-bayonne', name: { fr: 'Petit Bayonne', en: 'Petit Bayonne' }, windows: [
      { start: '2026-12-19T18:35:00+01:00', end: '2026-12-19T21:35:00+01:00', match: 'Aviron Bayonnais – USA Perpignan' },
      { start: '2026-12-19T20:00:00+01:00', end: '2026-12-20T02:00:00+01:00', match: null },
    ] },
  }],
}
const meta: Meta = {
  generatedAt: '2026-12-19T03:00:00.000Z', hiddenBelow: 50, sourceEvents: 600, dropped: {},
  territory: { id: 'pays-basque', name: { fr: 'Côte basque', en: 'Basque coast' }, communes: { '64102': 'Bayonne', '64024': 'Anglet', '64122': 'Biarritz' }, center: [-1.517, 43.487], zoom: 12, timezone: 'Europe/Paris' },
  days: [{ date: '2026-12-18', total: 1, shown: 1 }, { date: '2026-12-19', total: 3, shown: 2 }, { date: '2026-12-20', total: 0, shown: 0 }],
  attribution: [{ name: 'DATAtourisme', url: 'https://www.datatourisme.fr/', licence: 'Licence Ouverte 2.0', updatedAt: '2026-12-19T03:00:00.000Z' }],
}

async function open(page: Page, at = '2026-12-19T17:00:00+01:00', url = '/') {
  await page.clock.setFixedTime(new Date(at))
  await page.route('**/data/meta.json', (r) => r.fulfill({ json: meta }))
  await page.route('**/data/lively.geojson', (r) => r.fulfill({ json: lively }))
  await page.route('**/data/2026-12-19.geojson', (r) => r.fulfill({ json: file(saturday) }))
  await page.route('**/data/2026-12-18.geojson', (r) => r.fulfill({ json: file(friday) }))
  await page.route('**/data/2026-12-20.geojson', (r) => r.fulfill({ json: file([]) }))
  await page.goto(url)
}
const row = (page: Page, name: RegExp) => page.getByRole('listitem').getByRole('button', { name })

test('names lively areas in the evening, without a figure and outside the count', async ({ page }) => {
  await open(page)
  await expect(page.getByRole('heading', { name: 'Les prochaines sorties' })).toBeVisible()
  await expect(page.getByText('Quartiers souvent animés')).toHaveCount(0)
  await open(page, '2026-12-19T18:45:00+01:00')
  await expect(page.getByRole('heading', { name: 'Quartiers souvent animés' })).toBeVisible()
  await expect(page.getByText('Jusque vers 21 h 35. Après Aviron Bayonnais – USA Perpignan')).toBeVisible()
  await open(page, '2026-12-19T22:00:00+01:00')
  await expect(page.getByText('Jusque vers 2 h')).toBeVisible()
  await expect(page.getByText('Aucun rassemblement à 22 h')).toBeVisible()
  await open(page, '2026-12-19T18:00:00+01:00', '/?vue=brief')
  await expect(page.getByText('Petit Bayonne, de 18 h 35 à 2 h environ. Après Aviron Bayonnais – USA Perpignan.')).toBeVisible()
})

test('opens on now, hides small events, and the card explains the estimate', async ({ page }) => {
  await open(page)
  await expect(page.getByRole('heading', { name: 'Les prochaines sorties' })).toBeVisible()
  await expect(page.getByText('1 rassemblement à 17 h')).toBeVisible()
  await expect(row(page, /Perpignan/)).toContainText(/18 h 35\s*fin supposée/)
  await expect(row(page, /Visite guidée/)).toHaveCount(0)
  await row(page, /Perpignan/).click()
  await expect(page.getByRole('heading', { name: 'Aviron Bayonnais – USA Perpignan' })).toBeFocused()
  await expect(page.getByText(/Entre 6.800 et 13.000 personnes/)).toBeVisible()
  await expect(page.getByText('Environ 13 571 places.')).toBeVisible()
  await expect(page.getByText(/À 17 h, environ 6.800 à 13.000 personnes sur place/)).toBeVisible()
  await expect(page.getByText('Sortie de 18 h 35 à 19 h 05')).toBeVisible()
  await expect(page.getByText(/^Fin supposée/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'lnr.fr' })).toHaveAttribute('href', 'https://top14.lnr.fr/')
  await page.keyboard.press('Escape')
  await expect(row(page, /Perpignan/)).toBeFocused()
})

test('the slider moves the crowd through the day, with the keyboard too', async ({ page }) => {
  await open(page, '2026-12-19T12:00:00+01:00')
  await expect(page.getByRole('heading', { name: 'Plus tard' })).toBeVisible()
  const slider = page.getByRole('slider', { name: 'Heure affichée' })
  await slider.fill(String(18 * 60 + 45))
  await expect(slider).toHaveAttribute('aria-valuetext', '18 h 45')
  await expect(row(page, /Perpignan/)).toContainText('Les gens partent')
  await slider.press('ArrowRight')
  await slider.press('ArrowRight')
  await expect(page.getByRole('heading', { name: 'Terminés' })).toBeVisible()
  await expect(page).toHaveURL(/h=19:15/)
  await page.getByRole('button', { name: 'Maintenant' }).click()
  await expect(page.getByRole('heading', { name: 'Aucun rassemblement à 12 h' })).toBeVisible()
})

test('after midnight, the party from the evening before is still there', async ({ page }) => {
  await open(page, '2026-12-19T00:30:00+01:00')
  await expect(page.getByText('1 rassemblement à 0 h 30')).toBeVisible()
  await row(page, /Nuit au casino/).click()
  await expect(page.getByText(/Vendredi 18 décembre/i)).toBeVisible()
})

test('around an address: nearby crowds, next exit, distance', async ({ page }) => {
  let asked = ''
  await page.route('https://data.geopf.fr/geocodage/**', (r) => {
    asked = r.request().url()
    return r.fulfill({ json: { features: [
      { geometry: { coordinates: [-1.4815, 43.4905] }, properties: { label: '12 Avenue Maréchal Foch 64100 Bayonne' } },
      { geometry: { coordinates: [7.64, 48.94] }, properties: { label: 'Avenue Foch 67110 Niederbronn' } },
    ] } })
  })
  await open(page)
  const search = page.getByRole('searchbox', { name: 'Autour d’une adresse' })
  await search.fill('12 avenue foch')
  await expect(page.getByText('Niederbronn')).toHaveCount(0)
  await row(page, /Perpignan/).click()
  await expect(page.getByRole('search').getByRole('listitem')).toHaveCount(0) // closes when you go elsewhere
  await page.getByRole('button', { name: 'Fermer' }).click()
  await search.focus()
  await page.getByRole('button', { name: /12 Avenue Maréchal Foch/ }).click()
  expect(asked).toContain('q=12+avenue+foch')
  await expect(page.getByRole('heading', { name: 'À proximité : 12 Avenue Maréchal Foch, Bayonne' })).toBeVisible()
  await expect(page.getByText(/À 17 h, environ 6.800 à 13.000 personnes au total/)).toBeVisible()
  await expect(row(page, /Perpignan/)).toContainText('600 m')
  await page.getByRole('button', { name: '500 m' }).click()
  await expect(page.getByText(/Rien d’annoncé ici à cette heure/)).toBeVisible()
  expect(page.url()).not.toMatch(/Foch|43\.49/)
  await page.getByRole('button', { name: 'Voir toute la carte' }).click()
  await expect(search).toHaveValue('')
})

test('my location stays on the device', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 43.4851, longitude: -1.4791 })
  const urls: string[] = []
  page.on('request', (r) => urls.push(r.url() + (r.postData() ?? '')))
  await open(page)
  await page.getByRole('button', { name: 'Ma position' }).click()
  await expect(page.getByRole('heading', { name: 'À proximité : ma position' })).toBeVisible()
  await expect(row(page, /Perpignan/)).toContainText('50 m')
  expect(urls.filter((u) => u.includes('43.4851') || u.includes('1.4791'))).toEqual([])
  expect(page.url()).not.toContain('43.4')
})

test('small events appear on request; events without hours are listed apart', async ({ page }) => {
  await open(page, '2026-12-19T17:00:00+01:00')
  await page.getByRole('button', { name: 'Filtres' }).click()
  await page.getByLabel('Taille minimale').selectOption({ label: 'Toutes tailles' })
  await expect(row(page, /Visite guidée/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Horaires non communiqués' })).toBeVisible()
  // Event text is untrusted: markup must show as text.
  await expect(row(page, /<b>franco-allemand<\/b>/)).toBeVisible()
  await page.getByRole('button', { name: 'Sport', exact: true }).click()
  await expect(row(page, /Visite guidée/)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Filtres (2)' })).toBeVisible()
})

test('another day, English, and an empty day', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'English' }).click()
  await page.getByLabel('Choose a day').selectOption({ label: 'Sunday 20 December' })
  await expect(page.getByText(/Nothing at this time in our sources/)).toBeVisible()
  await expect(page).toHaveURL(/lang=en&jour=2026-12-20/)
})

test('the evening brief: biggest crowd, exits, and back to the map', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Brief' }).click()
  await expect(page.getByRole('heading', { name: 'Soirée du samedi 19 décembre' })).toBeFocused()
  await expect(page).toHaveURL(/vue=brief&jour=2026-12-19$/)
  await expect(page.getByText('Sortie de 18 h 35 à 19 h 05 environ')).toBeVisible()
  await expect(page.getByText('Et 1 événement de moins de 50 personnes.')).toBeVisible()
  await page.reload() // the link works on its own
  await page.getByRole('listitem').getByRole('button', { name: /Perpignan/ }).click()
  await expect(page.getByText(/Entre 6.800 et 13.000 personnes/)).toBeVisible()
  await expect(page).toHaveURL(/h=16:35&e=match-0001/)
})

test('at half past midnight, the brief is still about the evening before', async ({ page }) => {
  await open(page, '2026-12-19T00:30:00+01:00', '/?vue=brief')
  await expect(page.getByRole('heading', { name: 'Soirée du vendredi 18 décembre' })).toBeVisible()
  await page.getByRole('button', { name: /Nuit au casino/ }).click()
  await expect(page.getByText(/À 0 h 30, environ 350 à 650 personnes sur place/)).toBeVisible()
  await page.getByRole('button', { name: 'Brief' }).click()
  await page.getByLabel('Autre soirée').selectOption('2026-12-20')
  await expect(page.getByText(/Aucun rassemblement de plus de 50 personnes annoncé/)).toBeVisible()
})

test('old data is announced, and a failed load can be retried', async ({ page }) => {
  await open(page, '2026-12-20T20:00:00+01:00')
  await expect(page.getByRole('alert')).toContainText('Données anciennes')
  await page.unroute('**/data/meta.json')
  await page.route('**/data/meta.json', (r) => r.fulfill({ status: 500 }))
  await page.reload()
  await expect(page.getByRole('button', { name: 'Réessayer' })).toBeVisible()
})

test('tapping a place opens its card, tapping elsewhere looks around, and the page does not scroll', async ({ page }) => {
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
  await page.mouse.click(box.x + 25, box.y + box.height - 60) // away: closes the card
  await page.mouse.click(box.x + 25, box.y + box.height - 60)
  await expect(page.getByRole('heading', { name: 'À proximité : ce point de la carte' })).toBeVisible()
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
    await page.getByRole('searchbox').fill('avenue foch biarritz')
    await page.getByRole('search').getByRole('button', { name: /Foch/ }).first().click()
    await page.getByRole('slider').fill('1260')
    await page.waitForTimeout(3000)
    await page.screenshot({ path: `${process.env['SHOTS']}/${info.project.name}-around.png` })
    await page.locator('[data-id]').first().click()
    await page.waitForTimeout(2500)
    await page.screenshot({ path: `${process.env['SHOTS']}/${info.project.name}-card.png` })
    await page.goto('/?vue=brief&jour=2026-12-19')
    await page.getByRole('listitem').first().waitFor()
    await page.screenshot({ path: `${process.env['SHOTS']}/${info.project.name}-brief.png` })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    if (info.project.name === 'desktop') await page.pdf({ path: `${process.env['SHOTS']}/brief.pdf`, preferCSSPageSize: true, printBackground: false })
    console.log(info.project.name, errors)
  })
}

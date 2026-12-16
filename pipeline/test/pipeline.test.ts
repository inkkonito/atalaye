import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { classify } from '../src/classify/rules.ts'
import { loadConfig } from '../src/config.ts'
import { dedupe, similarTitles } from '../src/dedupe/dedupe.ts'
import { estimate } from '../src/estimate/estimate.ts'
import { roundCrowd } from '../src/estimate/round.ts'
import { exclusion } from '../src/exclude/exclude.ts'
import { Gathering } from '../src/model.ts'
import { occurrence, zonedIso } from '../src/normalise/time.ts'
import { mentions } from '../src/text.ts'

const TZ = 'Europe/Paris'
const config = await loadConfig(path.resolve(import.meta.dirname, '../..'))
const venue = (id: string) => config.venues.find((v) => v.id === id)

describe('venues', () => {
  const at = (address: string, insee: string) => config.venues.find((v) => v.insee === insee && v.match.some((m) => mentions(address, m)))?.id
  it.each([
    ['1 place de la Liberté Théâtre Michel-Portal', '64102', 'michel-portal'],
    ['1 allée de Quintaou Théâtre Quintaou / Petite salle', '64024', 'quintaou-petite'],
    ['1 allée de Quintaou Théâtre Quintaou', '64024', 'quintaou'],
    ['Allée de Quintaou Esplanade Quintaou', '64024', undefined], // the open-air market
    ['1 avenue Paul Pras', '64102', 'lauga'],
    ['Eglise Saint Martin Rue Saint Martin', '64122', undefined], // not the stadium
    ['Stade St-Martin', '64122', 'stade-saint-martin'],
    ['Place Bellevue', '64122', undefined],
    ["Parc des sports d'Aguilera, Jaï Alaï", '64122', 'jai-alai'],
    ["Rue de Pitchot La Halle d'Iraty", '64122', 'iraty'],
  ])('%s', (address, insee, id) => expect(at(address, insee)).toBe(id))
  it('has unique ids', () => expect(new Set(config.venues.map((v) => v.id)).size).toBe(config.venues.length))
})

describe('zonedIso', () => {
  it.each([
    ['2026-12-19', '20:30', '2026-12-19T20:30:00+01:00'],
    ['2027-07-14', '22:00', '2027-07-14T22:00:00+02:00'],
    ['2027-03-28', '01:30', '2027-03-28T01:30:00+01:00'], // clocks change at 02:00
    ['2027-03-28', '03:30', '2027-03-28T03:30:00+02:00'],
  ])('%s %s', (date, time, expected) => expect(zonedIso(date, time, TZ)).toBe(expected))
})

describe('occurrence', () => {
  it('ends after midnight when the end is earlier than the start', () => {
    expect(occurrence('2026-12-31', '21:00', '03:00', 3, TZ)).toEqual({
      start: '2026-12-31T21:00:00+01:00', end: '2027-01-01T03:00:00+01:00', timeQuality: 'exact',
    })
  })
  it('says when the end is assumed', () => {
    expect(occurrence('2026-12-19', '16:35', null, 2, TZ)).toMatchObject({ end: '2026-12-19T18:35:00+01:00', timeQuality: 'end_assumed' })
  })
  it('covers the day when there is no hour', () => {
    expect(occurrence('2026-12-19', null, null, 2, TZ).timeQuality).toBe('date_only')
  })
})

describe('exclusion', () => {
  const at = 'Place Bellevue'
  it.each([
    ["Visite guidée : L'Esprit des lieux - Annulée", 'cancelled'],
    ['Visita guiada : Casco viejo - Cancelada', 'cancelled'],
    ['Messe de minuit', 'sensitive'],
    ['Rassemblement contre la réforme', 'sensitive'],
    ['Réunion publique', 'sensitive'],
    ['Atelier pour enfants', 'children_only'],
    ['Abonnement saison', 'not_an_event'],
    ['Le Bourgeois Gentilhomme', null],
  ])('%s: %s', (title, expected) => expect(exclusion(title, [], at, false)).toBe(expected))
  it('keeps a street parade tagged for children, drops a small show', () => {
    expect(exclusion('Olentzero', ['ChildrensEvent', 'Parade'], at, false)).toBeNull()
    expect(exclusion('Spectacle', ['ChildrensEvent', 'ShowEvent'], at, false)).toBe('children_only')
  })
  it('drops an event with no single place', () => expect(exclusion('Animations', [], 'En ville', false)).toBe('no_single_place'))
})

describe('classify', () => {
  it.each([
    ['Visite guidée : Découvrir Bayonne', ['SportsEvent'], 'small'],
    ["Défilé d'Olentzero", ['Parade'], 'parade'],
    ['Queen vs. ABBA', ['Concert'], 'seated'],
    ['Hockey sur glace : Anglet Hormadi', ['SportsCompetition'], 'sport'],
    ['Quelque chose', [], 'unknown'],
  ])('%s', (title, types, rule) => expect(classify(title, types, undefined).rule).toBe(rule))
})

describe('estimate', () => {
  it('uses the capacity when it is known', () => {
    expect(estimate('sport', venue('jean-dauger'), false, config.estimation)).toMatchObject({ low: 6800, high: 13000, method: 'capacity', confidence: 'medium' })
  })
  it('falls back to a wide range, with low confidence', () => {
    expect(estimate('market', undefined, false, config.estimation)).toMatchObject({ low: 100, high: 600, method: 'category_default', confidence: 'low' })
  })
  it('ignores the capacity of a venue for a small visit', () => {
    expect(estimate('small', venue('gare-du-midi'), false, config.estimation).method).toBe('category_default')
  })
  it('never goes above the venue capacity', () => {
    for (const v of config.venues) expect(estimate('sport', v, true, config.estimation).high).toBeLessThanOrEqual(v.capacity)
  })
  it('rounds', () => expect([47, 677, 1218, 12892].map(roundCrowd)).toEqual([50, 700, 1200, 13000]))
})

describe('dedupe', () => {
  const make = (id: string, title: string, from: string, to: string, lng = -1.48): Gathering => Gathering.parse({
    id: id.padEnd(8, '0'), title, category: 'festival', venue: { name: 'Quartier', lat: 43.49, lng, insee: '64102' },
    start: `2026-12-19T${from}:00+01:00`, end: `2026-12-19T${to}:00+01:00`, timeQuality: 'exact',
    crowd: estimate('festival', undefined, false, config.estimation), status: 'scheduled',
    sources: [{ name: 's', url: `https://example.org/${id}`, licence: 'x', fetchedAt: 'x' }],
  })
  it('merges the same event and keeps both sources', () => {
    const out = dedupe([make('a', 'Le Noël de Saint Charles', '10:00', '21:00'), make('b', 'Le Noël de Saint Charles - Concours de pulls', '15:00', '16:00')])
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ title: 'Le Noël de Saint Charles', sources: [{}, {}] })
  })
  it('keeps two sessions of a show, and two distant places', () => {
    expect(dedupe([make('a', 'ABC Devos show', '15:00', '16:20'), make('b', 'ABC Devos show', '20:30', '21:40')])).toHaveLength(2)
    expect(dedupe([make('a', 'Marché de quartier', '08:00', '13:00'), make('b', 'Marché de quartier', '08:00', '13:00', -1.50)])).toHaveLength(2)
  })
  it('does not mix up different titles', () => expect(similarTitles('Candlelight - Les classiques de Noël', 'Candlelight - Hommage à Hans Zimmer')).toBe(false))
})

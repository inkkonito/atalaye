import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { gatheringKey, rank } from '../src/m0/rank.ts'
import { inseeFromCommune } from '../src/normalise/commune.ts'
import { parseSession } from '../src/normalise/record.ts'

const CORE = 'https://www.datatourisme.fr/ontology/core#'
const HOCKEY = 'https://data.datatourisme.fr/218e437f-b42d-30fe-b10c-3a70567fe773'
const hockey: unknown = JSON.parse(readFileSync(new URL('./fixture-record-hockey.json', import.meta.url), 'utf8'))

describe('parseSession', () => {
  it('reads the start time of a real record', () => {
    expect(parseSession(hockey, HOCKEY)).toEqual({
      startDate: '2026-12-30', endDate: '2026-12-30', startTime: '20:30', endTime: null, timeQuality: 'end_assumed',
    })
  })
  it('says date_only when there is no time', () => {
    const json = [{ '@id': 'x', [`${CORE}startDate`]: [{ '@value': '2026-12-21' }] }]
    expect(parseSession(json, 'x')).toMatchObject({ endDate: '2026-12-21', timeQuality: 'date_only' })
  })
  it('fails when the record is missing', () => {
    expect(() => parseSession([], HOCKEY)).toThrow('missing')
  })
})

describe('inseeFromCommune', () => {
  it.each([
    ['64200#Biarritz', '64122'], ['64100#Bayonne', '64102'], ['64600#Anglet', '64024'],
    ['64122#Urrugne', null], ['64200#Arcangues', null], ['', null],
  ])('%s gives %s', (raw, expected) => expect(inseeFromCommune(raw)).toBe(expected))
})

describe('rank on real titles', () => {
  it('excludes cancellations in French and Spanish', () => {
    for (const title of ["Visite guidée : L'Esprit des lieux - Annulée", 'Visite guidée : Bayonne en 60 minutes - ANNULEE', 'Visita guiada : Casco viejo - Cancelada'])
      expect(rank(title, ['SportsEvent'], '25 Place des Basques').verdict).toBe('excluded')
  })
  it('does not treat a guided visit typed SportsEvent as a match', () => {
    expect(rank('Visite guidée : Découvrir Bayonne', ['CulturalEvent', 'SportsEvent'], 'Office de tourisme').verdict).toBe('unlikely')
  })
  it('recognises matches and fairs, but not a concert with "vs" in its title', () => {
    expect(rank('Challenge Cup : Aviron Bayonnais VS Zebre Parme', ['SportsEvent'], 'Stade Jean Dauger').kind).toBe('sport')
    expect(rank('Salon Aux Vignobles', ['SaleEvent'], "Halle d'Iraty").verdict).toBe('likely')
    expect(rank('Candlelight - Queen vs. ABBA', ['Concert'], 'Théâtre du Casino Municipal').kind).toBe('show')
  })
  it('uses the venue capacity', () => {
    expect(rank('Le Bourgeois Gentilhomme', ['ShowEvent'], '23 Avenue du Maréchal Foch Gare du Midi')).toMatchObject({ low: 677, high: 1219 })
  })
  it('groups sessions of one show, not different places', () => {
    expect(gatheringKey('Candlelight - Les classiques de Noël', 43.483537, -1.5595)).toBe(gatheringKey('Candlelight - Hommage à Hans Zimmer', 43.483537, -1.5595))
    expect(gatheringKey('Olentzero', 43.5049, -1.5046)).not.toBe(gatheringKey('Olentzero', 43.4835, -1.5607))
  })
})

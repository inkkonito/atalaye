# Event sources for Bayonne, Anglet and Biarritz

Checked on 16 December 2026, on real data. Comparison days: the 16 Fridays and Saturdays from 8 January to 27 February 2027. "Relevant" means likely over 50 people, with the rough rules of [M0-report.md](M0-report.md).

## Result

| Sources | Days with 5 or more relevant gatherings | Range per day |
| --- | ---: | ---: |
| DATAtourisme alone | 1 of 16 | 2 to 5 |
| DATAtourisme + rugby and football fixtures + Atabal | 7 of 16 | 3 to 6 |

- Most other days reach 4, and one (12 February) reaches 3.
- On Fridays, 2 or 3 of these are morning markets. Evenings alone are thinner.
- Shows announced later are not counted, so near-date numbers should be higher.

| Day | DATAtourisme | Added | Total |
| --- | ---: | --- | ---: |
| Fri 8 Jan | 4 | Biarritz Olympique – Aurillac, 21:00 | 5 |
| Sat 9 Jan | 3 | Aviron Bayonnais FC – Le Poiré-sur-Vie, 19:00 | 4 |
| Fri 15 Jan | 4 | Atabal: Svinkels | 5 |
| Sat 16 Jan | 4 | Atabal: Janus Lester | 5 |
| Fri 22 Jan | 3 | Biarritz Olympique – Nevers | 4 |
| Sat 23 Jan | 2 | Aviron Bayonnais FC – Saint-Malo, 19:00; Atabal: Rock Tribute Night | 4 |
| Fri 29 Jan | 4 | Atabal: Kolinga | 5 |
| Sat 30 Jan | 3 | Atabal: Kid Francescoli | 4 |
| Fri 5 Feb | 4 | Atabal Dub Club | 5 |
| Sat 6 Feb | 3 | Atabal: Lee Fields | 4 |
| Fri 12 Feb | 2 | Atabal: Acid Arab | 3 |
| Sat 13 Feb | 4 | Aviron Bayonnais FC – Lorient 2, 19:00 | 5 |
| Fri 19 Feb | 3 | Biarritz Olympique – Oyonnax | 4 |
| Sat 20 Feb | 3 | Aviron Bayonnais – La Rochelle | 4 |
| Fri 26 Feb | 3 | Atabal: Mairu, Ibil Bedi | 4 |
| Sat 27 Feb | 5 | Atabal: Typhee | 6 |

Missing from DATAtourisme inside the M0 window: Aviron Bayonnais – Perpignan on Saturday 19 December at 16:35, and Aviron Bayonnais – Toulouse on Saturday 2 January at 21:00.

## Sources

| Source | What it gives here | Access | Decision |
| --- | --- | --- | --- |
| [DATAtourisme API](https://api.datatourisme.fr/v1/docs) | Same events as the CSV. Its schema has `startTime` and `endTime`. 1,000 requests an hour | Free key, [form](https://www.datatourisme.fr/utiliser-les-donnees/) | **Use.** Cleaner than reading one public page per event |
| [LNR, Aviron Bayonnais](https://top14.lnr.fr/club/bayonne/calendrier-resultats) and [Biarritz Olympique](https://prod2.lnr.fr/club/biarritz/calendrier-resultats) | Every home match. Kick-off times are fixed only a few weeks ahead | Public page | **Use by hand** in `data/fixtures.yaml`, checked monthly |
| [Atabal](https://www.atabal-biarritz.fr/) | About 30 shows up to May, none of them in DATAtourisme. The home page gives dates, not times | Public page, no feed found | **Use,** after asking them for a feed or permission |
| [Bayonne town agenda](https://www.bayonne.fr/information-transversale/tout-lagenda) | 248 entries with times. Mostly library, museum and tours. Adds the Aviron Bayonnais FC football matches | Public pages, 5 s crawl delay | **Football by hand,** skip the rest |
| [Anglet town agenda](https://www.anglet.fr/sorties/agendas/tout-lagenda/) | Dates and times in clean markup. Adds almost nothing on Fridays and Saturdays | Public pages | Later, for small concerts |
| [OpenAgenda](https://public.opendatasoft.com/explore/dataset/evenements-publics-openagenda/) | 19 upcoming entries in the three towns: 11 blood drives, 3 singles' meetups, 2 Atabal concerts | Public copy, no key needed | **Skip.** The cross-agenda request in the PRD is not worth sending for this area |
| [Ticketmaster Discovery API](https://developer.ticketmaster.com/support/terms-of-use/) | Not tested. France coverage not confirmed | Account and key | **Skip.** Terms limit storing content to "reasonable periods", a poor fit for republished static files |
| Listing sites (JDS, Guide du Pays basque) | Wide coverage | No open licence seen | Use to spot misses by eye, do not copy |

## Not checked

- The legal terms of the LNR and Atabal sites on reuse.
- Whether an API key returns every event and every hour the public records have.
- Bars, clubs and private parties: no source found.

The DATAtourisme "Diffuseur" platform [closes in October 2027](https://www.datatourisme.fr/2026/10/02/fermeture-progressive-de-la-plateforme-diffuseur/). The API and the data.gouv.fr CSV continue. Nothing was found about the public record pages that M0 reads for hours, which is another reason to move to the API.

## Businesses, venues and capacity

None of these gives events. They say what a place is, where it is and sometimes how many people it can hold. Tested on 16 December 2026.

| Source | What it gives here | Access | Decision |
| --- | --- | --- | --- |
| [Data ES](https://equipements.sports.gouv.fr/explore/dataset/data-es/), sports ministry | 56 facilities with stand capacity | No key | **Use** for stadiums and halls |
| [Basilic](https://www.data.gouv.fr/datasets/base-des-lieux-et-equipements-culturels-basilic), culture ministry | 145 cultural places. Seats for 5 cinemas, none for theatres | File, no key | **Use** for cinemas |
| [OpenStreetMap](https://overpass-api.de/) | In a box slightly wider than the three towns: 135 bars, pubs and clubs, 432 restaurants. Only 7 places have a capacity, and 20 of the 135 bars have opening hours | No key. The public servers failed several times during the test, so cache the result | **Use** for bar areas (v1.1) |
| [Recherche d'entreprises](https://recherche-entreprises.api.gouv.fr/docs/) | Registered businesses by activity: 204 drinking places, 712 restaurants. Some are registered at a home address | No key | Cross-check only |
| [BestTime](https://besttime.app/subscription/pricing) | Hourly forecast of how busy a venue is, 0 to 100. Coverage here not tested | Paid, from $29 a month | **Not for v1.** Over the €10 budget, and a relative score, not a headcount |

Stand capacity from Data ES: Jean Dauger 13,571 · Aguilera (Léon Larribau) 9,132 · Lauga 3,122 · Jaï Alaï 1,618 · Salle Saint-Jean 1,592 · Didier Deschamps 1,484 · Trinquet Moderne 1,338 · Patinoire de La Barre 1,080.

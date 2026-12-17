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
| [DATAtourisme API](https://api.datatourisme.fr/v1/docs) | Same events as the CSV. Its schema has `startTime` and `endTime`. 1,000 requests an hour | Free key, [form](https://www.datatourisme.fr/utiliser-les-donnees/) | **In use since 17 December 2026.** 7 requests a night. The CSV and public pages stay as a fallback |
| [LNR, Aviron Bayonnais](https://top14.lnr.fr/club/bayonne/calendrier-resultats) and [Biarritz Olympique](https://prod2.lnr.fr/club/biarritz/calendrier-resultats) | Every home match. Kick-off times are fixed only a few weeks ahead | Public page | **Use by hand** in `data/fixtures.yaml`, checked monthly |
| [Atabal](https://www.atabal-biarritz.fr/) | About 30 shows up to May, none of them in DATAtourisme. The home page gives dates, not times | Public page, no feed found | **Use,** after asking them for a feed or permission |
| [Bayonne town agenda](https://www.bayonne.fr/information-transversale/tout-lagenda) | 248 entries with times. Mostly library, museum and tours. Adds the Aviron Bayonnais FC football matches | Public pages, 5 s crawl delay | **Football by hand,** skip the rest |
| [Anglet town agenda](https://www.anglet.fr/sorties/agendas/tout-lagenda/) | Dates and times in clean markup. Adds almost nothing on Fridays and Saturdays | Public pages | Later, for small concerts |
| [OpenAgenda](https://public.opendatasoft.com/explore/dataset/evenements-publics-openagenda/) | 19 upcoming entries in the three towns: 11 blood drives, 3 singles' meetups, 2 Atabal concerts | Public copy, no key needed | **Skip.** The cross-agenda request in the PRD is not worth sending for this area |
| [Ticketmaster Discovery API](https://developer.ticketmaster.com/support/terms-of-use/) | Not tested. France coverage not confirmed | Account and key | **Skip.** Terms limit storing content to "reasonable periods", a poor fit for republished static files |
| Listing sites (JDS, Guide du Pays basque) | Wide coverage | No open licence seen | Use to spot misses by eye, do not copy |

## Not checked

- The legal terms of the LNR and Atabal sites on reuse.
- Bars and clubs: see [Nightlife and other types](#nightlife-and-other-types).

The DATAtourisme "Diffuseur" platform [closes in October 2027](https://www.datatourisme.fr/2026/10/02/fermeture-progressive-de-la-plateforme-diffuseur/). The API and the data.gouv.fr CSV continue. Nothing was found about the public record pages that M0 reads for hours, which is another reason to move to the API.

### API compared with the CSV

Run on 17 December 2026, for 16 to 24 December. Titles, hours, categories and estimates are identical for all shared events. The API had one newer event (Coupe de Noël des Ours Blancs, 20 December). It did not return one event that still has a public page (Marché des créateurs, Hôtel Plaza, 19 to 21 December); the reason is unknown. Upcoming events: 640 in the API, 646 in the CSV.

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

## Nightlife and other types

Checked on 16 December 2026, to find sources that cover what DATAtourisme misses.

### What we miss this weekend (18 to 20 December)

Goazen lists 12 events in the three towns that are not in our data, and a web search shows a 13th at the Atabal. Nothing in our data starts after 21:00 on these three days.

| Day | Missing from our data |
| --- | --- |
| Fri 18 | Duplex 22:00, La Rhapsodie (Seth Gueko), Mess 23:59, Astra 18:00, Mari Bar 22:00, Atabal Dub Club 22:00 |
| Sat 19 | Duplex 22:00, Molly's Pub 20:00, Sonotone 2.0 20:00, Aperock 21:00, Astra 18:00, Menage à 3 18:00 |
| Sun 20 | Aberdeen Records 10:30 |

Some are small bar nights, probably under 50 people. Goazen gives start times, not end times, and a few times look wrong (00:06 for La Rhapsodie).

The Anglet Christmas market has no hours in our data, so it is not on the map. The [town programme](https://cdt64.media.tourinsoft.eu/upload/PROGRAMME-NOEL-2026.pdf) gives them: 10:30 to 20:00, until 21:00 on Fridays and Saturdays, up to 20 December.

### Sources

| Source | What it gives here | Scales to other areas | Access | Decision |
| --- | --- | --- | --- | --- |
| [Goazen](https://goazen.info/a-propos) | Concerts, DJ sets and club nights: 160 places, 43 upcoming dates, Basque Country and Landes. Run by volunteers. Events are in schema.org markup | No, local | Public pages. The [terms](https://goazen.info/cgu) grant no reuse right | **Asked by email on 17 December 2026.** Best gain for this area. Use nothing until they agree |
| [HelloAsso API](https://dev.helloasso.com/reference/post_directory-forms) | Events sold by associations: galas, dinners, tournaments, village fetes. Filters by town and postcode. Content not tested | Unclear: one page says a partner key only shows [associations that linked their account](https://dev.helloasso.com/docs/consommation-des-évènements-associatifs-ha) | Needs the `FormOpenDirectory` right, given only to partners. The [partner page](https://info.helloasso.com/solutions/partenariats) asks for an existing legal structure and turns individuals away | **Asked on 17 December 2026,** through their contact form. Low odds |
| [Shotgun](https://shotgun.live/) | Club tickets | Yes | City pages block automated access. The [terms](https://res.cloudinary.com/shotgun/image/upload/v1773830497/Terms%20and%20Conditions/Current%20versions/Shotgun_-_GTC_-_EUR_-_04-05-2026_b6ovum.pdf) restrict copying. The API is per organiser | **Only with an agreement** |
| [Resident Advisor](https://ra.co/) | Electronic music nights | Yes | Blocks automated access | Skip |
| [Bandsintown](https://help.artists.bandsintown.com/en/articles/9186477-api-documentation) | Concerts by artist | Yes | Artists and partners only | Skip |
| [PredictHQ](https://www.predicthq.com/pricing) | Events with predicted attendance. Coverage here not tested | Yes | Paid, price on request. Right to republish not confirmed | Skip: over budget |
| [DiaLog](https://www.data.gouv.fr/datasets/base-de-donnees-nationale-de-la-reglementation-de-circulation), road orders | Here, only lorry limits and one delivery stop. No event closures | Yes, 6,857 orders in France | Open, no key | **Not useful here yet.** Check again later |
| Venue websites | Home pages of 52 bars, halls and clubs from OpenStreetMap: none has event markup | No | One by one | Skip |
| Amateur sport (FFF) | Fixtures by club | Yes | Site blocks automated access, no official open data found | Skip for now |

### Night spots without an agenda

OpenStreetMap has 134 bars and pubs and 6 nightclubs in a box slightly wider than the three towns, but closing times after midnight for only 10 places and no capacity for the nightclubs. It can support a "probably lively" area on weekend nights, without a figure or a name. It cannot support an estimate.

### Private parties

No source, and none wanted. They are not announced publicly, and locating them would mean using data about individuals, which the PRD rules out.

## Outlines of places (17 December 2026)

[BD TOPO](https://geoservices.ign.fr/bdtopo), from IGN, Licence Ouverte 2.0, no key. It covers all of France, so it scales. `npm run zones` reads the shapes of the three towns into `data/zones.geojson`: 174 named places taken as they are, and 35 set by hand in `data/zones.yaml`.

It is not read every night: the shapes rarely change, and a wrong one needs a person to spot it. The official outline of Stade Jean Dauger includes the training grounds, for example.

## Markets and bars (17 December 2026)

- **Markets:** `data/markets.yaml`, kept by hand. Hours come from the pages of [Biarritz](https://www.biarritz.fr/cadre-de-vie-bizi-ingurunea/au-quotidien/mes-commerces), [Bayonne](https://www.bayonne.fr/cest-a-bayonne/shopping/les-halles-de-bayonne) and [Anglet](https://www.anglet.fr/sorties/agendas/detail-dun-agenda/actualites/marche-de-noel-franco-allemand-5/). For the halls of the 5 Cantons, no town page was found: hours come from the [Guide du Pays basque](https://www.guide-du-paysbasque.com/fr/selon-mes-envies/gourmande/article-une-delicieuse-experience-aux-halles-des-cinq-cantons-a-anglet-89.html). One older listing puts the Saint-Martin market on another street.
- **Check again when the works end:** the halls of Bayonne are in temporary buildings on Esplanade Roland-Barthes.
- **Bars:** OpenStreetMap, ODbL. `npm run lively` writes `data/lively.geojson`, which stays in its own file because of that licence. The main server refuses scripts and the two mirrors are often down, so the script also accepts a saved answer. Today's file comes from one.

## Live attendance (17 December 2026)

Checked because the map only has announced events. No free, open and live headcount was found for the three towns.

| Source | What it gives | Decision |
| --- | --- | --- |
| [Orange Population Density](https://docs.developer.orange.com/network-apis/api-catalog/population-density-data/fr/0.3/getting-started) | People per square of about 110 by 150 m, anonymous, per half hour, all of France. **Not live:** measured data up to the day before, forecasts from today to one month ahead. [0.021 euro](https://docs.developer.orange.com/network-apis/api-catalog/population-density-data/fr/current/cost-calculator) before VAT per square and half hour: 0.32 for central Bayonne, 125 for the whole coast. The [Bouches-du-Rhône fire service](https://www.lemondeinformatique.fr/actualites/lireamp-colonel-marc-dumas-sdis-13--nous-devons-anticiper-la-quantite-de-population-sur-un-lieu-d-intervention-81238.html) had half-hourly data in 2020, through another Orange offer without a public price | Skip: too expensive (decided 17 December 2026) |
| [BestTime](https://besttime.app/subscription/pricing) | How busy a venue is compared with its usual level, in percent, not people. From 29 dollars a month | Skip: no headcount, coverage here not checked |
| Google Popular Times | No official API found | Skip: would need scraping |
| [Affluences](https://affluences.com/fr/legal) | Forecasts for the halls of the 5 Cantons | Skip: terms forbid reuse |
| [Txik Txak](https://transport.data.gouv.fr/datasets/offre-transport-du-reseau-txik-txak) | Live bus delays and alerts, open data. Not the number of passengers | Possible: alerts could show streets closed by an event |

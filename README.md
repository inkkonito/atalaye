# Atalaye

A public map of where people gather in Bayonne, Anglet and Biarritz: why, roughly how many, and until when.

It shows **estimates, never live counts**, and it is **not an operational tool**. What it must and must not do is in [docs/PRD.md](docs/PRD.md), and how it estimates is in [docs/METHOD.md](docs/METHOD.md).

## Run it

Needs Node 22 or later. No account and no key.

```bash
npm install
npm run build:data   # downloads the events, writes web/public/data
npm run dev          # opens the map
```

Add `?vue=brief` to the address for the evening brief: one page to read, share or print.

Events come from the DATAtourisme API when `DATATOURISME_API_KEY` is set ([free key](https://www.datatourisme.fr/utiliser-les-donnees/)). Without a key, or if the API fails, the job reads the public files instead: same events, but slower. On a Mac, keep the key in the keychain, never in a file here:

```bash
DATATOURISME_API_KEY=$(security find-generic-password -a atalaye -s datatourisme-api-key -w) npm run build:data
```

The map shows the real outline of each place, from the IGN BD TOPO database. They are stored in `data/zones.geojson`. After a change in `data/zones.yaml`, run `npm run zones`.

Areas with many bars are in `data/lively.geojson` (© OpenStreetMap contributors, ODbL). After a change in `data/lively.yaml`, run `npm run lively`. Regular markets are in `data/markets.yaml`, by hand.

Checks: `npm run typecheck`, `npm test`, `npm run test:e2e`.

## Where to change things

| File | What it holds |
| --- | --- |
| `data/venues.yaml` | Venue capacities. Each one needs a source |
| `data/fixtures.yaml` | Rugby and football home matches, updated by hand once a month |
| `data/estimation.yaml` | Crowd ranges and assumed durations |
| `territories/pays-basque.yaml` | The towns covered |
| `pipeline/src/exclude/exclude.ts` | What is never published |

## Data

Events: [DATAtourisme](https://www.datatourisme.fr/), Licence Ouverte 2.0. Basemap: Plan IGN. Other sources studied: [docs/SOURCES.md](docs/SOURCES.md).

## Licence

Code: [EUPL-1.2](LICENSE). Data keeps the licence of its source.

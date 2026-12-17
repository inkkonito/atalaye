# How Atalaye estimates a crowd

Every number is an estimate from public announcements. Nothing is counted, and nothing is live.

## The range

1. **The venue's capacity is known** (34 venues in `data/venues.yaml`, each with its source): capacity × the share usually present for that kind of event. Medium confidence.
2. **It is not known:** a usual range for that kind of event. Low confidence.

The shares and ranges are in `data/estimation.yaml`. They are starting guesses, to be corrected with real observations in milestone M3. For sports facilities, the capacity is the number of seats in the stands, so people standing are not included.

## Through the day

- People arrive over the 45 minutes before the start and leave over the 30 minutes after the end.
- When the source gives no end time, a usual duration is added and the card says "assumed end".
- An event with a date but no hours is listed apart. It is never on the map or in the curve above the slider.
- An event that runs past midnight stays visible the next day until everyone should have left.
- The curve above the slider uses a square-root scale, so that a full stadium does not hide the rest of the day.

## On the map

- The shape is the real outline of the place: a building, a square, or the main pitch and stands of a stadium. It comes from the IGN BD TOPO database. Halls and stadiums were checked one by one on aerial photos.
- The shape shows the place, not the crowd: people in the streets around it are not drawn.
- The shade shows the crowd: under 500 people, under 3,000, and above. The range is written next to the place. Where labels would overlap, the largest crowds keep theirs, and the others appear when zooming in.
- A dashed circle means that no open data gives the outline. Its size means nothing.
- The PRD asked for circles sized by crowd and coloured by category. This replaces them since 17 December 2026.

## Areas often busy

- An area needs at least 5 bars, pubs or clubs close together in OpenStreetMap. There are four: Petit Bayonne, Saint-Esprit, the left bank of the Nive, and the market halls of Biarritz. Their names are in `data/lively.yaml`.
- They show on Friday and Saturday from 20:00 to 02:00, on New Year's Eve, and for 3 hours after a match of 3,000 people or more in the same town. These hours are assumptions, to check in the field.
- They never have a figure and never count in a total: we know where the bars are, not how many people are there tonight.
- They miss places without many bars on the map, such as beaches in summer.

## What is left out

Cancelled events, events for children only, and political, union or religious gatherings never reach the published files. An event without one clear place is dropped too.

## Known limits

- Many gatherings appear in no open source. An empty map does not mean empty streets.
- Streets and squares have no capacity, so markets and street parties are the least certain.
- Atabal concerts are missing until the venue agrees to the reuse of its programme.

/** Lower case, no accents, single spaces: for comparing French text. */
export const fold = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’']/g, "'").toLowerCase().replace(/\s+/g, ' ').trim()

const placeText = (text: string) => ` ${fold(text).replace(/[-,/]+/g, ' ').replace(/\bst(e?)\b/g, 'saint$1').replace(/\s+/g, ' ').trim()} `
/** Whole words only: "lauga" must not match "laugarenea". */
export const mentions = (address: string, place: string) => placeText(address).includes(placeText(place))

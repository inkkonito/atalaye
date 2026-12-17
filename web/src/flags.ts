import type { Category } from '../../pipeline/src/model.ts'

/**
 * One maritime-signal pattern per category, so that a category is readable by
 * shape as well as by colour. Shapes fill a 24 × 24 square and are clipped to a disc.
 */
const BLUE = '#0f5fb0', YELLOW = '#f6c700', RED = '#c8202f', WHITE = '#fff', INK = '#0c2440'
const bg = (fill: string) => `<rect width="24" height="24" fill="${fill}"/>`

export const FLAGS: Record<Category, string> = {
  concert: `${bg(YELLOW)}<rect x="12" width="12" height="24" fill="${BLUE}"/>`,
  show: `${bg(RED)}<path d="M12 2 22 12 12 22 2 12z" fill="${WHITE}"/>`,
  sport: `${bg(WHITE)}<path d="M9 0h6v9h9v6h-9v9H9v-9H0V9h9z" fill="${BLUE}"/>`,
  festival: `${bg(YELLOW)}<path d="M0 0h24L0 24z" fill="${RED}"/>`,
  market: `${bg(WHITE)}<path d="M0 0h12v12H0zM12 12h12v12H12z" fill="${RED}"/>`,
  exhibition: `${bg(BLUE)}<rect x="7" y="7" width="10" height="10" fill="${WHITE}"/>`,
  conference: `${bg(WHITE)}<rect y="8" width="24" height="8" fill="${INK}"/>`,
  party: `${bg(INK)}<path d="M0 0 24 24M24 0 0 24" stroke="${YELLOW}" stroke-width="6"/>`,
  other: `${bg(BLUE)}<rect y="8" width="24" height="8" fill="${YELLOW}"/>`,
}

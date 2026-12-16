import type { Category } from '../../pipeline/src/model.ts'
import { FLAGS } from './flags.ts'

export const CATEGORIES_LIST = Object.keys(FLAGS) as Category[]

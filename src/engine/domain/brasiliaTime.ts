/** Brasília has had no daylight saving time since 2019 (Decreto 9.772/2019), so it is always UTC−3. */
const BRASILIA_OFFSET_MS = 3 * 3_600_000

const brasiliaDateTime = (date: Date): string =>
  `${new Date(date.getTime() - BRASILIA_OFFSET_MS).toISOString().slice(0, 19)}-03:00`

const brasiliaDate = (date: Date): string => brasiliaDateTime(date).slice(0, 10)

export { brasiliaDate, brasiliaDateTime }

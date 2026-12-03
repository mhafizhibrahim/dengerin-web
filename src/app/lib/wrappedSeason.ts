export function getWrappedYear(now: Date): number {
  const month = now.getMonth()
  return month === 0 ? now.getFullYear() - 1 : now.getFullYear()
}

export function isWrappedSeason(now: Date): boolean {
  const month = now.getMonth()
  const day = now.getDate()
  return month === 11 || (month === 0 && day <= 15)
}

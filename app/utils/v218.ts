// Demó v2.18 (gyűjtő v2.18, B-090): az AI-összefoglaló automatikus újragenerálásának időzítése
/** az utolsó tétel- / anyagmódosítás után ennyi ms-mal indul az újragenerálás (a teszt ágon a fejlesztői részletekben állítható) */
export const PRO_DELAY_DEFAULT = 3000
/** mentéskor legfeljebb ennyi ms-ig várunk az összefoglalóra, utána hibaág (az AI-bekezdés üres, a tényrész mentődik) */
export const PRO_WAIT_LIMIT = 20000
/** a tárolt késleltetés beolvasása (érvénytelen / hiányzó értéknél az alapérték) */
export function parseDelay(raw: string | null | undefined): number {
  if (raw === null || raw === undefined || raw === '') return PRO_DELAY_DEFAULT
  const v = Number(raw)
  return Number.isFinite(v) && v >= 0 && v <= 60000 ? Math.round(v) : PRO_DELAY_DEFAULT
}

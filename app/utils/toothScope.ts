// Demó v2.29 – gyűjtő v2.29 6. pont: kezelés és fog összeillése – általános szabály a díjlistából.
// Általános elv: a díjlista minden kezeléstípusnál megadhatja, milyen fogra érvényes (toothScope). Ha a diktálásban hallott fog
// nem érvényes a kezelésre, a tétel nem kerül kérdés nélkül a fogra: fog nélkül jön létre, a „melyik fog?” kérdés a hallott fogszámot mutatja,
// az oldal / állcsont szerint illő fog előjelölt (magától nem kerül be). Új kezelés–fog szabály kód nélkül, a díjlista adatával jön létre.
import { TOOTH_SCOPE } from './catalog219'
import { isPrimary, selectTeeth, validTooth } from './teeth'
import type { DB, ToothScope, TreatmentType } from './types'

export const isWisdomTooth = (n: number) => n >= 11 && n <= 48 && n % 10 === 8 && validTooth(n)
export const isPermanentTooth = (n: number) => n >= 11 && n <= 48 && validTooth(n) && !isPrimary(n)

/** a fog érvényes-e a kezelésre (a tartományos tételnél – híd, sínezés – minden foga maradó fog) */
export function fitsToothScope(scope: ToothScope | undefined, tooth: number | null | undefined, range?: number[]): boolean {
  if (!scope || !tooth) return true
  if (scope === 'wisdom') return isWisdomTooth(tooth)
  if (scope === 'primary') return isPrimary(tooth)
  return [tooth, ...(range || [])].every(isPermanentTooth)
}
/** a típus érvényességi adata (a változat az alaptételé) */
export function toothScopeOf(types: TreatmentType[], id: string): ToothScope | undefined {
  const t = types.find(x => x.id === id); if (!t) return undefined
  return t.toothScope ?? (t.variantOf ? types.find(x => x.id === t.variantOf)?.toothScope : undefined)
}
/** a díjlista-kód érvényességi adata (a változat kódja „SS05_3” → SS05) */
export const scopeForCode = (code: string | undefined) => (code ? TOOTH_SCOPE[code.split('_')[0]!] : undefined)

/**
 * az illő fog a hallott fogszámhoz, ha az oldal / állcsont elhangzott (side: 'R' | 'L', jaw: 'U' | 'D'; a hiányzót a hallott fog adja):
 * nyolcas – az oldal / állcsont szerinti nyolcas; tejfog – az azonos helyű tejfog; maradó fog – az azonos helyű maradó fog. Különben nincs.
 */
export function fittingTooth(scope: ToothScope, heard: number, side: string | null, jaw: string | null): number | undefined {
  if (!side && !jaw) return undefined
  const q0 = Math.floor(heard / 10), qp = q0 > 4 ? q0 - 4 : q0, p = heard % 10
  const r = side ? side === 'R' : qp === 1 || qp === 4, u = jaw ? jaw === 'U' : qp <= 2
  const q = u ? (r ? 1 : 2) : (r ? 4 : 3)
  const out = scope === 'wisdom' ? q * 10 + 8 : scope === 'primary' ? (p <= 5 ? (q + 4) * 10 + p : NaN) : q * 10 + p
  return fitsToothScope(scope, out) && validTooth(out) ? out : undefined
}
/** a „melyik fog?” kérdés választásai az érvényességi adat szerint: nyolcasnál a négy nyolcas, egyébként a jelöltek közül az érvényesek */
export function scopeChoices(scope: ToothScope, cands: number[]): number[] {
  if (scope === 'wisdom') return [18, 28, 38, 48]
  return cands.filter(n => fitsToothScope(scope, n))
}

/** v2.30 1. pont (B-169): a „melyik fog?” kérdés legördülőjének kínálata a díjlista érvényességi adata szerint (általános, nem tejfog-specifikus):
 * tejfogra szóló kezelésnél a tejfogak (51–55, 61–65, 71–75, 81–85), bölcsességfognál a nyolcasok, maradó fogra szólónál a maradó fogak – a páciens fogazatától függetlenül */
export function scopeTeeth(scope: ToothScope): number[] {
  return [...selectTeeth('permanent'), ...selectTeeth('primary')].filter((n, i, a) => a.indexOf(n) === i && fitsToothScope(scope, n))
}
/** v2.30 1. pont 2.: életszerűségi jelzés a kérdésnél, ha a kezelés a páciens kora alapján nem életszerű (a meglévő kor-szabály határai: tejfog-korhatár, maradó fog 6 év alatt).
 * Csak jelzés: a választás megmarad (a ritka, felnőttkori perzisztáló tejfog is rögzíthető), magától semmi nem kerül be. */
export function scopeAgeWarn(scope: ToothScope | undefined, age: number | null | undefined, ageLimit = 14): string | undefined {
  if (!scope || age === null || age === undefined) return undefined
  if (scope === 'primary' && age >= Math.max(ageLimit, 14)) return `Tejfogra szóló kezelés ${age} éves páciensnél – biztosan tejfog? (felnőttnél ritka, megmaradt tejfog lehet)`
  if ((scope === 'permanent' || scope === 'permanentRange' || scope === 'wisdom') && age < 6) return `Maradó fogra szóló kezelés ${age} éves páciensnél – biztosan maradó fog?`
  return undefined
}
/** v2.29 6. pont: a díjlista érvényességi adatának pótlása a meglévő (böngészőben tárolt) díjlistához – a már megadott adat megmarad */
export function ensureV229Scope(db: DB): DB {
  db.types.forEach(t => {
    if (t.toothScope !== undefined || t.variantOf) return
    const s = scopeForCode(t.code); if (s) t.toothScope = s
  })
  return db
}

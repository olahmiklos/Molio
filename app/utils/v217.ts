// Demó v2.17 – B-087: a fog tételkártyájának 📦 sora a ténylegesen levonásra kerülő anyagmennyiséget mutatja
import { compositeShade } from './v220'
export interface ToothMat { id: string; name: string; qty: number | null; unit: string; diff: boolean }
interface TypeLike { id: string; mats: { item: string; qty: number }[] }
interface ItemLike { id: string; name: string; unit: string; kw?: string[]; replaces?: string | null }
interface TxItem { typeId: string; state: string; key?: string }
interface RowLike { id: string; qty: number; checked: boolean; st?: string }
/**
 * A fog tételeinek anyagai a ténylegesen levonásra kerülő (diktált / kézzel javított) mennyiséggel – azonos a Felhasznált anyagokkal.
 * Több tételnél a tételre jutó mennyiség; ha az anyag a tételekre nem bontható, csak a neve szerepel (mennyiség nélkül).
 * A le nem vont (nem pipált / 0 mennyiségű) anyag nem szerepel.
 */
export function toothMats(types: TypeLike[], items: ItemLike[], all: TxItem[], focus: TxItem[], rows: RowLike[], shades: Record<string, string> = {}): ToothMat[] {
  const live1 = (id: string) => rows.some(r => r.id === id && r.checked && r.qty > 0)
  const shadeOf = (id: string) => { const it = items.find(i => i.id === id); return it ? compositeShade({ name: it.name, kw: it.kw || [] }) : null }
  /** v2.21 (B-111): a csomag anyaga helyett ténylegesen felhasznált változat – a tétel fogszíne szerint, illetve ha a csomag anyagát a változat lecserélte */
  const used = (i: TxItem, id: string): string => {
    const vars = items.filter(v => v.replaces === id && live1(v.id)).map(v => v.id)
    if (!vars.length) return id
    const sh = i.key ? shades[i.key]?.replace('.', ',') : undefined
    const hit = sh ? [id, ...vars].find(v => live1(v) && shadeOf(v) === sh) : undefined
    return hit || (rows.some(r => r.id === id) ? id : vars[0]!)
  }
  const matsOf = (i: TxItem) => (types.find(t => t.id === i.typeId)?.mats || []).map(m => ({ id: used(i, m.item), qty: m.qty }))
  const pkgOf = (i: TxItem, id: string) => matsOf(i).filter(m => m.id === id).reduce((a, m) => a + m.qty, 0)
  const live = all.filter(i => i.state !== 'notdone')
  const mineAll = focus.filter(i => i.state !== 'notdone')
  const ids = [...new Set(mineAll.flatMap(i => matsOf(i).map(m => m.id)))]
  const out: ToothMat[] = []
  ids.forEach(id => {
    const it = items.find(x => x.id === id); if (!it) return
    const row = rows.find(r => r.id === id)
    if (row && !(row.checked && row.qty > 0)) return
    const users = live.filter(i => pkgOf(i, id) > 0)
    const mine = mineAll.filter(i => pkgOf(i, id) > 0)
    let qty: number | null = null
    if (row) {
      if (users.length === mine.length) qty = row.qty
      else if (Math.abs(users.reduce((a, i) => a + pkgOf(i, id), 0) - row.qty) < 1e-9) qty = mine.reduce((a, i) => a + pkgOf(i, id), 0)
    }
    out.push({ id, name: it.name.split(' (')[0]!, qty, unit: it.unit, diff: rows.some(r => r.id === id && (r.st === 'diff' || r.st === 'dict')) })
  })
  return out
}

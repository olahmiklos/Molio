// Demó v2.17 – B-087: a fog tételkártyájának 📦 sora a ténylegesen levonásra kerülő anyagmennyiséget mutatja
export interface ToothMat { id: string; name: string; qty: number | null; unit: string; diff: boolean }
interface TypeLike { id: string; mats: { item: string; qty: number }[] }
interface ItemLike { id: string; name: string; unit: string }
interface TxItem { typeId: string; state: string }
interface RowLike { id: string; qty: number; checked: boolean; st?: string }
/**
 * A fog tételeinek anyagai a ténylegesen levonásra kerülő (diktált / kézzel javított) mennyiséggel – azonos a Felhasznált anyagokkal.
 * Több tételnél a tételre jutó mennyiség; ha az anyag a tételekre nem bontható, csak a neve szerepel (mennyiség nélkül).
 * A le nem vont (nem pipált / 0 mennyiségű) anyag nem szerepel.
 */
export function toothMats(types: TypeLike[], items: ItemLike[], all: TxItem[], focus: TxItem[], rows: RowLike[]): ToothMat[] {
  const pkgOf = (typeId: string, id: string) => types.find(t => t.id === typeId)?.mats.filter(m => m.item === id).reduce((a, m) => a + m.qty, 0) || 0
  const live = all.filter(i => i.state !== 'notdone')
  const mineAll = focus.filter(i => i.state !== 'notdone')
  const ids = [...new Set(mineAll.flatMap(i => (types.find(t => t.id === i.typeId)?.mats || []).map(m => m.item)))]
  const out: ToothMat[] = []
  ids.forEach(id => {
    const it = items.find(x => x.id === id); if (!it) return
    const row = rows.find(r => r.id === id)
    if (row && !(row.checked && row.qty > 0)) return
    const users = live.filter(i => pkgOf(i.typeId, id) > 0)
    const mine = mineAll.filter(i => pkgOf(i.typeId, id) > 0)
    let qty: number | null = null
    if (row) {
      if (users.length === mine.length) qty = row.qty
      else if (Math.abs(users.reduce((a, i) => a + pkgOf(i.typeId, id), 0) - row.qty) < 1e-9) qty = mine.reduce((a, i) => a + pkgOf(i.typeId, id), 0)
    }
    out.push({ id, name: it.name.split(' (')[0]!, qty, unit: it.unit, diff: rows.some(r => r.id === id && (r.st === 'diff' || r.st === 'dict')) })
  })
  return out
}

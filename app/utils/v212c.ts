// Demó v2.12c – gyűjtő v2.12 9. pont (Main-nézet előnézete: megmaradó állapot) és 10. pont (ⓘ súgó elhelyezése a képernyőn belül).

/** a „Main-nézet előnézete” kapcsoló állapotának kulcsa (az adott böngészőben marad meg, amíg ki nem kapcsolják) */
export const PREVIEW_KEY = 'molio-main-nezet'
interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
export function readPreview(st: Store | undefined | null): boolean {
  try { return st?.getItem(PREVIEW_KEY) === '1' } catch { return false }
}
export function writePreview(st: Store | undefined | null, on: boolean): void {
  try { if (on) st?.setItem(PREVIEW_KEY, '1'); else st?.removeItem(PREVIEW_KEY) } catch { /* privát mód */ }
}

/** 10. pont (c): az ⓘ buborék helye (fixed pozíció): alapból a jel alatt, középre igazítva; ha alul nincs hely, fölötte; mindig a képernyőn belül */
export function placeTip(r: { left: number; right: number; top: number; bottom: number }, size: { w: number; h: number }, vw: number, vh: number, gap = 6, margin = 8) {
  const w = Math.min(size.w, vw - 2 * margin)
  let left = (r.left + r.right) / 2 - w / 2
  left = Math.max(margin, Math.min(left, vw - w - margin))
  let top = r.bottom + gap
  if (top + size.h > vh - margin) top = r.top - gap - size.h
  top = Math.max(margin, Math.min(top, Math.max(margin, vh - size.h - margin)))
  return { left, top, maxWidth: vw - 2 * margin }
}

/** 6. pont (a): a Fog-panel „előzmény” sora – a páciens legutóbbi (korábbi) kezelése az adott fogon */
export interface HistRec { patientId: string; date: string; teeth: number[]; typeIds: string[]; items?: { tooth: number | null; typeId: string }[] }
export function toothHistory(records: HistRec[], patientId: string, tooth: number, beforeDate?: string) {
  const mine = records.filter(r => r.patientId === patientId && r.teeth.includes(tooth) && (!beforeDate || r.date <= beforeDate)).sort((a, b) => b.date.localeCompare(a.date))
  return mine.map(r => ({ date: r.date, typeIds: r.items ? [...new Set(r.items.filter(i => i.tooth === tooth).map(i => i.typeId))] : r.typeIds }))
}
/** 6. pont (b): melyik anyagsorok tartoznak a tételhez (a művelet kezelési csomagja alapján) – kölcsönös kiemeléshez */
export function matsOfType(types: { id: string; mats: { item: string }[] }[], typeId: string): string[] {
  return types.find(t => t.id === typeId)?.mats.map(m => m.item) || []
}

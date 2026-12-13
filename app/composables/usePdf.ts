// PDF ügyfélkarton letöltése a böngészőben – B-086: vektoros PDF (pdf-lib), beágyazott Raleway betűvel (a betűfájl a buildből, nem CDN-ről).
// A demó a PDF-et nem tárolja, csak letölti.
import { useDataStore } from '~/stores/data'
import { useUiStore } from '~/stores/ui'
import { cartonPdf, pdfFileName, PDF_FONT_URLS, type PdfImg } from '~/utils/pdf'

let fontCache: Promise<{ regular: ArrayBuffer; bold: ArrayBuffer }> | null = null
const getBytes = async (u: string) => { const r = await fetch(u); if (!r.ok) throw new Error(`a betűfájl nem tölthető be: ${u}`); return r.arrayBuffer() }
const loadFonts = () => (fontCache ||= Promise.all([getBytes(PDF_FONT_URLS.regular), getBytes(PDF_FONT_URLS.bold)]).then(([regular, bold]) => ({ regular, bold })).catch(e => { fontCache = null; throw e }))

/** a csatolt kép bájtjai: JPEG / PNG közvetlenül, más formátum (pl. WebP) vásznon át JPEG-ként */
async function imgBytes(u: string, mime: string): Promise<PdfImg | null> {
  const buf = await (await fetch(u)).arrayBuffer()
  if (/jpe?g/i.test(mime)) return { bytes: buf, type: 'jpg' }
  if (/png/i.test(mime)) return { bytes: buf, type: 'png' }
  const im = new Image()
  await new Promise(res => { im.onload = res; im.onerror = res; im.src = u })
  if (!im.naturalWidth) return null
  const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight
  c.getContext('2d')!.drawImage(im, 0, 0)
  const b = await new Promise<Blob | null>(res => c.toBlob(res, 'image/jpeg', 0.9))
  return b ? { bytes: await b.arrayBuffer(), type: 'jpg' } : null
}

export function usePdf() {
  const data = useDataStore()
  const ui = useUiStore()
  const files = useFiles()
  async function download(pid: string, date: string) {
    const db = data.db
    const p = db.patients.find(x => x.id === pid); if (!p) return
    try {
      const recIds = new Set(db.records.filter(r => r.patientId === pid && r.date === date).map(r => r.id))
      const imgs: Record<string, PdfImg> = {}
      for (const a of db.attachments.filter(a => a.recordId && recIds.has(a.recordId) && (a.mime || '').startsWith('image/'))) {
        const u = await files.urlOf(a.id); if (!u) continue
        try { const im = await imgBytes(u, a.mime || ''); if (im) imgs[a.id] = im } catch { /* a kép kimarad */ }
      }
      // v2.13 2. pont: géppel olvasható jelölés (PDF Info: „AI-assisted, clinician-approved”), ha a napi kezelésekben AI-segítséggel készült, jóváhagyott szöveg van
      const ai = db.records.some(r => recIds.has(r.id) && (!!r.summary?.pro?.ai || !!r.summary?.approval?.items.length))
      const bytes = await cartonPdf(db, pid, date, { fonts: await loadFonts(), imgs, info: { title: pdfFileName(p.name, date).replace(/\.pdf$/, ''), ai } })
      const el = document.createElement('a')
      el.href = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }))
      el.download = pdfFileName(p.name, date)
      document.body.appendChild(el); el.click(); el.remove()
      setTimeout(() => URL.revokeObjectURL(el.href), 8000)
      ui.toast('PDF letöltve')
    } catch (e) {
      ui.toast(`A PDF nem készült el: ${(e as Error).message}`)
    }
  }
  return { download }
}

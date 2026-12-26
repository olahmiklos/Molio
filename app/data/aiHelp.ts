// v2.29 5. pont: a Súgó „AI a Molióban” blokkja. A szöveg egyetlen forrása a kézikönyv azonos című fejezete (docs/kezikonyv.md),
// így a programban olvasható és a letölthető PDF-változat nem térhet el egymástól.
import manual from '../../docs/kezikonyv.md?raw'
import type { HelpBlock } from './betanitas'

export const AI_HELP_TITLE = 'AI a Molióban'
/** a Súgó címe, amely az AI-blokknál nyílik meg (az AI-tájékoztató „Részletek” linkje) */
export const AI_HELP_LINK = '/sugo?fejezet=ai'

/** a kézikönyv egy „# …” fejezete a Súgó blokkjaiként: „## …” → alcím, bekezdés és „- …” felsorolás */
export function manualChapter(md: string, title: string): HelpBlock[] {
  const out: HelpBlock[] = []
  let on = false
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trim()
    if (line.startsWith('# ')) { on = line.slice(2) === title; continue }
    if (!on || !line) continue
    if (line.startsWith('## ')) { out.push({ h: line.slice(3), p: [], li: [] }); continue }
    if (!out.length) out.push({ h: '', p: [], li: [] })
    const text = line.replace(/\*\*\(v[\d.–-]+\)\*\*\s*/g, '').replace(/\*\*/g, '')
    const block = out[out.length - 1]!
    if (text.startsWith('- ')) block.li!.push(text.slice(2))
    else block.p!.push(text)
  }
  return out
}

export const AI_HELP: HelpBlock[] = manualChapter(manual, AI_HELP_TITLE)

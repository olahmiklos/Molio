// Demó v2.28 – gyűjtő v2.28 2. pont: a bölcsességfog-diktálás szöveg-előkészítése (a normalizált diktálási szövegen, a v2.27b előkészítés után).
/** a római számmal mondott fokozat („III. fokozat”) – a pont ne legyen mondathatár, a fokozat a díjlista-változat kulcsszava („iii fokozat”) */
export function rewrite228(t: string): string {
  return t.replace(/(?<![a-z0-9])(i{1,3})\.\s*(fokozat[a-z]*)/g, '$1 $2')
}

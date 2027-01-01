// B-172: a bölcsességfog-eltávolítás után mondott oldal / állcsont („Bölcsességfog eltávolítása bal lent.”) ugyanaz, mint az elöl álló
// („Bal lent bölcsességfog eltávolítása.”) – az előkészített (kisbetűs, ékezet nélküli) szövegben az oldalszó a „nyolcas” elé kerül.
// Csak akkor, ha az oldal és az állcsont is elhangzott, és utána a mondatrész véget ér (más fogjelölés nem következik).
const SIDE: Record<string, string> = { bal: 'bal', balra: 'bal', baloldalt: 'bal', baloldalon: 'bal', jobb: 'jobb', jobbra: 'jobb', jobboldalt: 'jobb', jobboldalon: 'jobb' }
const JAW: Record<string, string> = { also: 'also', alul: 'also', lent: 'also', felso: 'felso', felul: 'felso', fent: 'felso' }
const S = Object.keys(SIDE).join('|'), J = Object.keys(JAW).join('|')
const RE = new RegExp(`(?<![a-z0-9])nyolcas(\\s+(?:eltavolit|kivetel|kihuzas|extrakci)[a-z]*)\\s*,?\\s+(?:(${S})\\s+(${J})|(${J})\\s+(${S}))(?=\\s*(?:[.,;!?]|$))`, 'g')
export function wiseSideAfter(t: string): string {
  return t.replace(RE, (_m, take: string, s1?: string, j1?: string, j2?: string, s2?: string) => `${SIDE[(s1 || s2)!]} ${JAW[(j1 || j2)!]} nyolcas${take}`)
}

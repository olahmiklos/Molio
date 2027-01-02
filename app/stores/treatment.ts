// Aktuális kezelés: diktálás értelmezése, fogak és felszínek, anyagjavaslat, díj, jóváhagyás,
// fogazati státusz felvétele, csatolmányok (2.2, 2.2.1, 2.2.5–2.2.7)
import { defineStore } from 'pinia'
import { useDataStore } from './data'
import { usePatientStore } from './patient'
import { useSuggestionStore } from './suggestion'
import { addDays, fmtDate, fromMin, nowMin, today, uid } from '~/utils/dates'
import type { LotUse, Planned, PlannedItem, Surface, SurfaceMap, TreatmentRecord, VisitItem } from '~/utils/types'
import { analyze, analyzeItems, anyKw, analyzeStatus, fillNotes, inferredPairs, negatedFacts, rootStepLines, type ItemParse, type NegFacts, type NegPair, type ParseResult, type StatusParse, tokenize, findTeeth, cardinalTooth, cardPos, numVal, ordinalOf, mirrorTooth, isTempFill } from '~/utils/parser'
import { closeOnly, goneOnly, insertLines, negItemsExpand } from '~/utils/v219b'
import { plainAiItems } from '~/utils/v220'
import { screenAiOps } from '~/utils/v223'
import { aiDiff, allowedTeeth, nextStepFrom, pairLabels, recordedMat, saidMaterials, screenAiTeeth, toothHints, toothShades } from '~/utils/v221'
import { ponticOf, shortMatName, sutureItem, sutureType } from '~/utils/v222'
import { addHeardMaterial, learnMatSynonym, NEW_GROUP } from '~/utils/newMaterial'
import { v219bLines } from '~/utils/lfSet'
import { applyAmbText, applyVariants, effectiveChoice, findAmbiguities, holdFlagged, lifeCheck, nextStepSlot, noteOverride, pickQuestions, spanItems, treatStatus, type AmbHit, type CandId, type LifeNote } from '~/utils/v211'
import { freeSlots } from '~/utils/calendar'
import { ageOn } from '~/utils/dates'
import { itemFee, pkgForItems, recordForAppt, typeNames } from '~/utils/logic'
import { allTeeth, SURFACE_ORDER, toothLabel, validTooth } from '~/utils/teeth'
import { scopeAgeWarn, scopeChoices, scopeTeeth, toothScopeOf } from '~/utils/toothScope'
import { inferSummary, learnable, learnAnswer, learnedAnswer, matTargets, narrowTeeth, planToothFits, qtypeOf, suspendAnswer, type InferMark } from '~/utils/v230b'
import { guessDocType } from '~/utils/defaults'
import { useRepository } from '~/repositories'
import { consumeStock, expiredOnly, previewLots, returnStock, type LotAsk } from '~/utils/stock'
import { hasAnesthesia, patientInfoDraft, usableBatches } from '~/utils/office'
import { draftExpiry, liveDrafts, patientFuture } from '~/utils/v22'
import { preprocess, type DictFlag, type PipeResult } from '~/utils/dict/pipeline'
import { resolveToothQs, toothConflicts, toothQuestions, type ToothConflict, type ToothQuestion } from '~/utils/v28'
import { buildVocab } from '~/utils/dict/vocab'
import { reviewFlags, type PairLite } from '~/utils/dict/review'
import { buildPrompt } from '~/utils/dict/prompt'
import { DEFAULT_HALLU as DEFAULT_HALLU_LIST } from '~/utils/dict/filters'
import { useDictStore } from './dict'
import type { DictResult } from './voice'
import { THRESHOLDS } from '~/utils/dict/similar'
import { findMacros, comboSig, shouldRecommend, type MacroHit, type SourceConflict } from '~/utils/dict/macro'
import { correctionPairs, guessCat, isRiskyCat, scopeOf } from '~/utils/dict/learn'
import type { PromptStyle } from '~/utils/dict/prompt'
import { previousNextSteps, queueInfo } from '~/utils/v24'
import { CORR_RE, NEG_RE, PERIO_RE, netLineText, recordContentSig, safetyNet, statusOfferOf, summaryAfterEdit } from '~/utils/v227'
import { dedupeExtraction, dropPerio, isFdi, rawPre227b, rewrite227b } from '~/utils/v227b'
import { deviations, offerMute, statusFindingLine, summarySkeleton, summaryText, usualQty, type SummaryLine } from '~/utils/v26'
import { norm } from '~/utils/dates'
import { freeLine, freeStatements, layCheck, layIncluded, numberCheck, stmtId, tokenUse, type FreeLine, type TokenUse } from '~/utils/v210'
import { anesthFacts, dropAnesthDone, detailFacts, diagLine, doneShades, withShade, diagnoses, EVENT_RE, eventSentences, extraKinds, fillPrefix, infoFacts, isShadeOnly, missingData, missingLine, noteDismiss, sentenceDetails, shadePlan, wantsShade, type Missing } from '~/utils/v211b'
import { clauseWithKw, clauseWithTooth, clauseWithWord, matchRules, type InterpRule } from '~/utils/dict/interp'
import { STOP as STOP_W } from '~/utils/dict/vocab'
import { useUiStore } from './ui'
import { useAppointmentStore } from './appointment'
import { conflictHits, correctedLine, corrections, dedupeStmts, dedupeTexts, DEMO_CONFLICTS, lineConflicts, sumPrefsOf, type ConflictHit, type Correction, type LayCand } from '~/utils/v211c'
import { closingRows, infoChannels, keptAppt, type ClosingPick, type ClosingRow } from '~/utils/v212'
import { parseDelay, PRO_DELAY_DEFAULT, PRO_WAIT_LIMIT } from '~/utils/v218'
import { aiErrOf, approvalLog, checkProSummary, dropFabricated, logAiCall, proInput, proSentenceSources, stripIds, withAiFooter } from '~/utils/v213c'
import { usePerioStore } from './perio'
import { clinicalWords, matAt, opAt } from '~/utils/dict/segment'
import { openClarify, rankAsks, toClarify, type AskQ } from '~/utils/clarify'
import { rewrite228 } from '~/utils/v228'
import { screenProText, stripHeld } from '~/utils/proScreen'
import { gapItems, gapOps, gapQty, gapTeeth, screenGapHints, type GapHint } from '~/utils/v226b'
import { resolveForTooth } from '~/utils/v219'
import { fillPlan, fixLaySurfaces, planAskText, type PlanAsk } from '~/utils/v215'
import { fixSurfaceTerms, nextPlanType, proSignature, startView, surfaceFacts, typeVisitKind, viewAfter, visitKinds, visitMismatch, visitLine, type VisitKind } from '~/utils/v214b'
import { mentionLine, perioMentions } from '~/utils/perio'
import { perioOn } from '~/utils/v212b'
import { bnoHits, bnoLine, maskBno, itemDiag, reportOk, refreshRecordReport, reportRows, reportSig, saveReport, siteFin, type BnoHit, type Fin, type RepPick, type ReportIn } from '~/utils/v226'
import { classifySentence, dropViewCmds, nextStatusCtx, restTeeth, rmWarnIds, routeDictation, splitSentences, splitStatus, statusOfSentences, type RouteResult } from '~/utils/v212c'
import { acceptPkgUpdate, applyChoice, assembleItems, matchesPlan, countPkgMods, deductible, pairKey, pkgModCandidates, planMaterials, prefillPlan, saveQuestion, taskMarks, unconfirmed, type PlanChoice, type SItem } from '~/utils/v27d'
export type { SItem, SItemState } from '~/utils/v27d'

export type RowState = 'ok' | 'diff' | 'dict' | 'pkg' | 'manual' | 'macro'
export interface MatRow { id: string; pk: number; dq?: number; dRel?: number; st: RowState; auto: number; qty: number; manual: boolean; checked: boolean; /** v2.12c 7. pont: a törölt tétel csomagjában volt, de a diktált / kézzel átírt mennyiség megmaradt – ⚠ ellenőrizendő */ rmWarn?: boolean; /** v2.4 15. pont: a sor (részben) rövidítésből jön */ macro?: string; /** v2.6 6. pont: a csomagból el nem hangzott anyag – csak javaslat */ sug?: boolean; /** v2.7d: csak tervezett (még meg nem erősített) tételből várható anyag – mentéskor nem vonódik le */ planned?: boolean }

interface Session {
  key: string
  recordId: string | null
  patientId: string
  appointmentId: string | null
  doctorId: string
  date: string
  time: string
  text: string
  teeth: number[]
  types: string[]
  rmTeeth: number[]
  rmTypes: string[]
  manualSurf: SurfaceMap
  rmSurf: SurfaceMap
  overrides: Record<string, number>
  unchecked: string[]
  extra: string[]
  planned: Planned | null
  focusTooth: number | null
  mode: 'treat' | 'status'
  sterBatch: string | null
  statusText: string
  statusEdits: Record<string, string[]>
  /** kezelési tételek (spec v2.1, 2. pont): foganként kézzel hozzárendelt műveletek, törölt párok, elhalasztott / javasolt állapot */
  assign: Record<string, string[]>
  rmPairs: string[]
  /** v2.7d: 'done' = a tervezett tétel kézzel megerősítve („Elvégezve”) */
  itemState: Record<string, 'postponed' | 'suggested' | 'done'>
  planItems: PlannedItem[]
  hasPlan: boolean
  /** javasolt kezelések (12. pont): kézzel felvettek, a diktálásból felismertek közül törölt, módosított adatok */
  sugExtra: SugDraft[]
  rmSug: string[]
  sugMeta: Record<string, Partial<SugDraft>>
  /** diktálásból felismert fogállapot-változások (4. pont): kikapcsoltak és kézzel felvettek */
  statusOff: string[]
  statusManual: Record<string, string[]>
  confirmedConf: string[]
  /** a ⚠ jelölésű anyagsorok, amelyeket az orvos / asszisztens megerősített (spec v2.2, 4. pont) */
  confirmedRows: string[]
  /** v2.3: a ⚠ sorok választásai (szó-egyeztetés, kétértelmű szó), a megoldott jelzések, fogcserék, a diktálás adatai és az AI-értelmezés */
  picks: Record<string, string>
  resolved: Record<string, string>
  toothSub: Record<number, number>
  dict: { recognizer: string; live: string; seconds: number; differs: boolean; fallback: boolean; noSpeech: boolean; noted: string[]; whisper?: string; browserFinal?: string
    /** v2.8 3. pont: a két felismerő eltérő fogszámai (az utolsó diktálásból) */
    toothConf?: ToothConflict[] }
  /** v2.8 3. pont: a fogszám-kérdésekre adott válaszok (eltérés-kulcs → választott fog) */
  toothAns?: Record<string, number>
  /** v2.4 8. pont: a tervezett, de szándékosan el nem végzett tételek („Nem történt meg”) – kulcs → megjegyzés */
  notDone: Record<string, string>
  /** v2.4 15. pont: a rövidítéshez választott fog, a kétértelmű elhagyás döntése, a visszaállított (elhagyott) sorok */
  macroTooth: Record<string, number>
  macroOmit: Record<string, number>
  macroRestore: string[]
  /** v2.4 6. pont: az ebben a kezelésben visszavont tanult szabályok */
  undoRules: string[]
  /** v2.5 4. pont: az ebben a kezelésben tanult értelmezési szabályok (a következő diktálástól érvényesek, itt még nem futnak le),
   * a kézzel hozzáadott anyaghoz tanult szabály (a mennyiség utólagos módosítása ezt frissíti), és az itt lefutott tanult szabályok (mérés) */
  learnedHere?: string[]
  interpItem?: Record<string, string>
  seenRules?: string[]
  /** v2.6 6. pont: a csomagból el nem hangzott, de elfogadott („Hozzáadom”) anyagok */
  pkgOk?: string[]
  /** v2.24 3. pont 7.: az anyagok, amelyeknél megerősítették a lejárt tétel felhasználását */
  lotOk?: string[]
  /** v2.24 1. pont: betöltött hangfelvételből készül – öntanulás nincs */
  fromFile?: boolean
  /** v2.25 (B-137): üres kezeléssel indított felvétel – a korábbi piszkozat nem töltődik be, és megmarad */
  ownDraft?: boolean
  /** v2.7d: az előtöltött tételek megjegyzései (a javasolt tételből) */
  planNotes?: Record<string, string>
  /** v2.6 8. pont: a kezelési összefoglaló sorai (javítva / törölve / elfogadva) és a laikus változat kapcsolója */
  sumEdit?: Record<string, string>
  sumDel?: string[]
  sumOk?: string[]
  /** v2.11b 9. pont 4.: az ebben a kezelésben „nem releváns”-nak jelölt hiányzó adatok (fog:kezeléstípus:adat) */
  reqOff?: string[]
  sumLayDev?: boolean
  sumAi?: { state: 'idle' | 'run' | 'done' | 'err'; lines: Record<string, string>; /** v2.10 3. pont: a szabad közlések AI-mondata (szakmai + laikus) */ free?: Record<string, { text?: string; lay?: string }>; /** az AI-hoz küldött azonosítók */ sent?: string[]; error?: string; /** 8. alpont: hívásonként a küldött mondatok, a tokenszám és a számellenőrzés */ calls?: SumCall[] }
  /** v2.10 3. pont 6.: a lefolyás / megjegyzés / egyéb sor a laikus változatba is (kapcsoló); az orvos által egyenként engedett (jelölt) mondatok */
  sumLayFree?: boolean
  sumLayForce?: string[]
  ai: { state: 'idle' | 'run' | 'done' | 'err'; model: string; items: { tooth: number | null; typeId: string; status: string }[]; materials: { item: string; qty: number }[]; error: string; /** v2.21 (B-107): a le nem vezethető fogszám miatt kiesett AI-tételek kezeléstípusai */ dropped?: string[]; /** v2.26b 5. pont 4.: AI-javaslat a nem értett szakaszokra (csak koppintásra kerül be) */ gaps?: GapHint[] }
  /** v2.11 7. pont: a visszakérdezésre adott válaszok (kétértelműség-kulcs → jelölt) */
  ambAns?: Record<string, string>
  /** B-083: a fogszín-visszakérdezés válaszai (kulcs → fog; 0 = egyik sem) */
  shadeAns?: Record<string, number>
  /** v2.26a 8. pont: finanszírozás (a kezelésnél átváltva), a Jelentés választásai (tételkulcs → kód), a Lezárás megnyitásakor frissült lista */
  fin?: Fin
  repPick?: Record<string, RepPick>
  repSnap?: { sig: string; at: string; items: ReportIn['items']; said: BnoHit[] }
  /** v2.11 5. pont: az elfogadott életszerűségi jelzések (kulcs → 'ok' | 'fix') */
  lifeOk?: Record<string, string>
  /** B-050: az érvénytelen fogszámú tétel választott foga (érvénytelen fogszám → választott fog) */
  looseTooth?: Record<string, number>
  /** v2.25 5. pont 1a.: a „melyik fog?” kérdések válaszai (típus, illetve „next:típus” → fog); a megválaszolt kérdések száma; a „Rendben” után tisztázandónak hagyott kérdések */
  askTooth?: Record<string, number>
  /** v2.28 1. pont: a lezárt kezelés szerkesztése közben feltöltött csatolmányok (a „Törlés” ezeket is elveti) */
  editAtt?: string[]
  /** v2.28 2. pont: a fokozat nélkül mondott bölcsességfog-eltávolítás fokozat-kérdésére adott válasz (fog, illetve „0” = fog nélkül → a díjlista-tétel) */
  wiseGrade?: Record<string, string>
  askN?: number
  askLater?: Record<string, boolean>
  /** v2.30b (2. pont 7.): a visszavont következtetések (kulcs → igaz) – újraértelmezéskor sem kerülnek vissza, helyettük kérdés / sor */
  inferOff?: Record<string, boolean>
  /** v2.30b (2. pont 2., 4.): a kérdés nélkül megadott válaszok jelölése (tanult válasz, előjegyzett fokozat) – visszavonhatók */
  inferKept?: Record<string, InferMark>
  /** B-054: a diktálásból (a szövegből) kijelölt fogak és kezeléstípusok – a szövegből kikerülve a kezelésből is kikerülnek */
  dictTeeth?: number[]
  dictTypes?: string[]
  /** v2.12c 7. pont: a kézzel felvett tételek (csomagjuk azonnal levonandó, diktált kezelésnél is), a tételtörlés után ⚠ anyagsorok */
  manualAdded?: string[]
  rmWarn?: string[]
  /** v2.12c 11. pont: a kétértelmű (lehet parodontális mérés) mondatok – egy koppintásos megerősítésig */
  perioAsk?: string[]
  /** v2.13 9. pont: az AI által írt szakmai összefoglaló (ai: az eredeti AI-szöveg; text: a szerkesztett / jóváhagyandó szöveg; sig: a bemenet lenyomata) */
  pro?: { state: 'idle' | 'run' | 'done' | 'err' | 'wait'; ai: string | null; text: string | null; model?: string; error?: string; sig?: string; edited?: boolean
    /** v2.18 (B-090): a tételek és az anyagok lenyomata, amelyhez a szöveg készült / készül */ isig?: string
    /** v2.18 (B-090): az elavult (már nem látható) AI-szöveg – csak a „frissült” jelöléshez */ prevAi?: string | null
    /** v2.18 (B-090): a futó AI-hívás azonosítója (a már nem érvényes hívás eredménye nem kerül be) */ runId?: number
    /** v2.18 (B-090): az ellenőrző szabály által kivett (kitalált klinikai tartalmú) mondatok */ removed?: string[]
    /** v2.14 3. pont: a tételből vett hivatalos alakra cserélt elírt szakkifejezések */ fixes?: { from: string; to: string }[]
    /** v2.14 7. pont: a korábban elkészült összefoglaló a módosult diktálás / tételek miatt újra elkészült (a Lezárás ablakban látszik) */ refreshed?: boolean
    /** v2.14 6. pont: a lezárt kezelésből betöltött (mentett) összefoglaló */ saved?: boolean }
  /** v2.14 8. pont: a záró összesítőben kézzel javított vizit-fajta (üres: a rögzített tartalomból adódik) */
  visitKinds?: VisitKind[]
  /** v2.14 8. pont: az aktuális nézet (kiindulás a tervezett kezelésből, a diktálás mondatonként átváltja) */
  view?: VisitKind
  /** v2.15 1. pont: a kiinduló nézet (a tervezett kezelésből) – a teljes diktálás mondatonkénti besorolása innen indul */
  view0?: VisitKind
  /** v2.15 2. pont: az utolsó felismert (kezelés / státusz) mondat, amely a nézetet legutóbb beállította */
  viewSrc?: string
  /** v2.15 3. pont (B-078): a fog nélküli tervezett tétel kérdésére adott válasz (tétel kulcsa → fog; 0 = egyik sem) */
  planFill?: Record<string, number>
  /** v2.13 10. pont C: a záró összesítőben szerkesztett laikus e-mail szöveg */
  infoEdit?: string
}

/** v2.10 3. pont 8.: egy összefoglaló-AI hívás a Fejlesztői részletekhez */
export interface SumCall { at: string; ids: string[]; sentences: string[]; tokens: TokenUse; ok: boolean; error?: string; checks: { id: string; ok: boolean; missing: number[] }[] }

export interface SugDraft { key: string; tooth: number | null; typeId: string; surfaces: Surface[]; urgency: 'urgent' | 'recommended' | 'later'; due: string | null; note: string
  /** v2.11c 10. pont 3.: az összefoglalóból elfogadott időpont-javaslat – mentéskor lefoglalódik */
  book?: { date: string; time: string } | null }

const EMPTY_PARSE: ParseResult = { teeth: [], surfaces: {}, orphanSurfaces: [], types: [], qty: {}, rel: {}, offDentition: [] }
const EMPTY_ITEMS: ItemParse = { done: [], suggested: [], suggestOnlyTeeth: [], doneTypes: [], conflicts: [] }

/** v2.28 2. pont: a kimondott I. fokozat („első fokozat”, „elsőfokú”) – ilyenkor nincs fokozat-kérdés */
const GRADE_SAID = /(?<![a-z])(?:elso|egyes|1\.?|i\.?)\s*fokozat|elsofoku/
export const useTreatmentStore = defineStore('treatment', () => {
  const data = useDataStore()
  const patients = usePatientStore()
  const db = computed(() => data.db)
  const s = ref<Session | null>(null)
  const parsed = ref<ParseResult>(EMPTY_PARSE)
  const statusParsed = ref<StatusParse>({ teeth: {}, unparsed: [], offDentition: [] })
  const itemParse = ref<ItemParse>(EMPTY_ITEMS)
  /** v2.16 (B-082): a diktálásban elhangzott-e a státuszfelvétel szóbeli jelzése („Státuszfelvétel.”) */
  const statusSaid = ref(false)
  const dictStatus = ref<Record<string, string[]>>({})
  /** v2.19b (gyűjtő v2.19 3. pont): a diktálásban tagadott műveletek / anyagok (az előnézetben áthúzva, „nem történt”); 6., 8. pont: a következtetett tételek (⚠) */
  const negated = ref<NegFacts>({ pairs: [], items: [] })
  const inferred = ref<(NegPair & { why: 'felszin' | 'befejezett' })[]>([])
  /** az értelmezett kezelési szöveg (a v2.19b összefoglaló-soraihoz) */
  const parseText = ref('')
  const sugs = useSuggestionStore()
  let timer: ReturnType<typeof setTimeout> | null = null
  let sTimer: ReturnType<typeof setTimeout> | null = null

  const isBound = (id: string) => !!db.value.types.find(t => t.id === id)?.toothBound
  /** v2.28 2. pont: a bölcsességfog-eltávolítás alaptétele (SS05) és fokozatai */
  const wiseBaseId = () => db.value.types.find(t => (t.kw || []).includes('bolcsessegfog*') && !t.variantOf)?.id
  const wiseType = (id: string) => { const b = wiseBaseId(); return !!b && (id === b || db.value.types.find(t => t.id === id)?.variantOf === b) }
  /** v2.28 2. pont: a fokozat-kérdésre adott válasz a tételre (a fog nélküli tétel a „0” kulcson; a fog megadása után is érvényes) */
  const gradeOf = <T extends { tooth: number | null; typeId: string }>(p: T, g: Record<string, string>): T => {
    if (p.typeId !== wiseBaseId()) return p
    const v = g[String(p.tooth ?? 0)] ?? g['0']
    return v && v !== p.typeId && db.value.types.some(t => t.id === v) ? { ...p, typeId: v } : p
  }
  const patient = computed(() => (s.value ? patients.byId(s.value.patientId) : undefined))
  const dentition = computed(() => patient.value?.dentition || 'permanent')

  function base(o: Partial<Session> & { patientId: string; doctorId: string; date: string; time: string }): Session {
    return { key: 'k' + uid(), recordId: null, appointmentId: null, text: '', teeth: [], types: [], rmTeeth: [], rmTypes: [], manualSurf: {}, rmSurf: {}, overrides: {}, unchecked: [], extra: [], planned: null, focusTooth: null, mode: 'treat', sterBatch: usableBatches(db.value)[0]?.batch || null, statusText: '', statusEdits: {}, assign: {}, rmPairs: [], itemState: {}, planItems: [], hasPlan: false, sugExtra: [], rmSug: [], sugMeta: {}, statusOff: [], statusManual: {}, confirmedConf: [], confirmedRows: [], picks: {}, resolved: {}, toothSub: {}, dict: { recognizer: 'kézi', live: '', seconds: 0, differs: false, fallback: false, noSpeech: false, noted: [] }, ai: { state: 'idle', model: '', items: [], materials: [], error: '' }, notDone: {}, macroTooth: {}, macroOmit: {}, macroRestore: [], undoRules: [], ...layDefaults(), ...o }
  }
  /** v2.11c 1. pont 6.: a páciensnek küldött változat alapbeállítása a Beállításokból (tanács be; lefolyás / megjegyzés és eltérés-mondat a beállítás szerint) */
  const layDefaults = () => { const p = sumPrefsOf(db.value); return { sumLayFree: p.layFree, sumLayDev: p.layDev } }
  const nowSlot = () => fromMin(Math.min(Math.max(Math.floor(nowMin() / 30) * 30, db.value.settings.startHour * 60), db.value.settings.endHour * 60 - 30))

  /** az előjegyzett tételek: a foglalás saját tételei, vagy a tervezett fogak × a foglalt műveletek */
  function plannedItemsOf(a: { items?: PlannedItem[]; planned?: Planned | null; typeIds: string[] }): PlannedItem[] {
    if (a.items?.length) return a.items.map(i => ({ ...i, surfaces: [...i.surfaces] }))
    const out: PlannedItem[] = []
    a.typeIds.forEach(tid => {
      if (isBound(tid) && a.planned?.teeth.length) a.planned.teeth.forEach(n => out.push({ tooth: n, typeId: tid, surfaces: [...(a.planned!.surfaces[n] || [])] }))
      else out.push({ tooth: null, typeId: tid, surfaces: [] })
    })
    return out
  }
  /** v2.7d (gyűjtő v2.7 6. pont, felülírja a v2.4 8. pont 5. alpontját): a tervezett tételek előtöltődnek, „tervezett” állapotban –
   * a fogtérképen a fogak bejelölve, a felszínek a tervből, a várható anyagok a csomagból; elvégzettnek csak megerősítés után számítanak */
  function prefill(x: Session) {
    const pf = prefillPlan(x.planItems, x.planned)
    x.planned = pf.planned
    pf.teeth.forEach(n => { if (!x.teeth.includes(n)) x.teeth.push(n) })
    if (pf.teeth.length) x.focusTooth = pf.teeth[0]!
    const notes: Record<string, string> = {}
    x.planItems.forEach(p => { const g = p.suggestionId ? db.value.suggestions.find(v => v.id === p.suggestionId) : null; if (g?.note) notes[pairKey(p.tooth, p.typeId)] = g.note })
    x.planNotes = notes
  }
  /** B-048: a diktálás feldolgozott állapota munkamenethez kötött – új munkamenet indításakor és lezáráskor teljesen kiürül
   * (különben az előző páciens pontosításai, tanácsai, ütközései és szabad mondatai addig látszanak, amíg nincs új diktálás) */
  function resetParse() {
    parsed.value = EMPTY_PARSE; itemParse.value = EMPTY_ITEMS; dictStatus.value = {}
    pipe.value = emptyPipe(); corrs.value = []
    toothQs.value = []; pendingToothTypes.value = new Set()
    macroHits.value = []; macroConflicts.value = []; interpApplied.value = []; ambHits.value = []
    statusParsed.value = { teeth: {}, unparsed: [], offDentition: [] }
    sumUndo.value = null
    dictRest.value = null; lastRemoved.value = null; lastRoute.value = null; statusSaid.value = false
  }
  /** kezelés indítása az időpontból: a páciens és az előjegyzett tételek átkerülnek (összevont időpontnál mindkét kezelés tételei) */
  function startFromAppointment(apptId: string) {
    const a = db.value.appointments.find(x => x.id === apptId); if (!a) return
    const planned = a.planned ? JSON.parse(JSON.stringify(a.planned)) as Planned : null
    const planItems = plannedItemsOf(a)
    s.value = base({ patientId: a.patientId, appointmentId: a.id, doctorId: a.doctorId, date: today(), time: a.date === today() ? a.start : nowSlot(), types: [], planned, teeth: [], assign: {}, planItems, hasPlan: true, manualSurf: {} })
    prefill(s.value)
    resetParse()
    restoreDraft()
    initView(planItems.map(i => i.typeId))
  }
  /** v2.4 8. pont 9.: indítás a páciens előjegyzett (javasolt) kezelési tételéből: a „Mai feladat” a tételből készül */
  function startFromSuggestion(sid: string) {
    const g = db.value.suggestions.find(x => x.id === sid); if (!g) return
    s.value = base({ patientId: g.patientId, doctorId: g.performerId || patients.byId(g.patientId)?.doctorId || db.value.doctors[0]!.id, date: today(), time: nowSlot(), planItems: [{ tooth: g.tooth, typeId: g.typeId, surfaces: [...g.surfaces], suggestionId: g.id }], hasPlan: true, planned: g.tooth ? { teeth: [g.tooth], surfaces: g.surfaces.length ? { [g.tooth]: [...g.surfaces] } : {} } : null })
    prefill(s.value)
    resetParse()
    restoreDraft()
    initView([g.typeId])
  }
  function startNew(pid: string, o: { fresh?: boolean } = {}) {
    const pdoc = patients.byId(pid)?.doctorId
    s.value = base({ patientId: pid, doctorId: pdoc || db.value.doctors[0]!.id, date: today(), time: nowSlot() })
    resetParse()
    if (o.fresh) { s.value.ownDraft = true; restored.value = false } else restoreDraft()
    // időpont nélkül: a kezelési terv következő tétele (ha van), különben kezelési nézet (váratlan / sürgős páciens)
    const nt = nextPlanType(db.value.suggestions, pid)
    initView(nt ? [nt] : [])
  }
  /** v2.14 8. pont: a kiinduló nézet a tervezett kezelésből – mód-választó lépés nélkül, a képernyő azonnal diktálható.
   * Paro-státusznál a parodontális diagram eleve nyitva (bekapcsolt funkcióval); a diktálás bármikor átváltja. */
  function initView(planTypeIds: string[]) {
    const x = s.value; if (!x) return
    x.view = startView(planTypeIds, db.value.types, perioOn(db.value))
    x.view0 = x.view
    if (x.view === 'perio') usePerioStore().start(x.patientId)
  }
  /** a nézet kézi váltása (a kicsi, másodlagos gombokkal – csak a kézi rögzítéshez) */
  function setView(v: VisitKind) { const x = s.value; if (x) x.view = v }
  /* ---------- diktálási piszkozat (spec v2.2, 4. pont): 7 napig megmarad, készletet nem von le ---------- */
  const draftOf = (pid: string, apptId: string | null) => liveDrafts(db.value).filter(d => d.patientId === pid && d.appointmentId === apptId).sort((a, b) => b.savedAt.localeCompare(a.savedAt))[0]
  const restored = ref(false)
  function restoreDraft() {
    const x = s.value; restored.value = false; if (!x || x.recordId) return
    const d = draftOf(x.patientId, x.appointmentId)
    if (d && d.text.trim()) { x.text = d.text; if (d.fromFile) x.fromFile = true; restored.value = true; applyParse() }
  }
  function saveDraft() {
    const x = s.value; if (!x || x.recordId) return
    db.value.drafts = liveDrafts(db.value).filter(d => !(d.patientId === x.patientId && d.appointmentId === x.appointmentId && (x.ownDraft ? d.sess === x.key : !d.sess)))
    if (x.text.trim()) db.value.drafts.push({ id: uid(), patientId: x.patientId, appointmentId: x.appointmentId, recordId: null, doctorId: x.doctorId, text: keptText(x), ...(x.fromFile ? { fromFile: true } : {}), ...(x.ownDraft ? { sess: x.key } : {}), savedAt: new Date().toISOString(), expires: draftExpiry() })
  }
  function dropDraft(pid: string, apptId: string | null) { db.value.drafts = db.value.drafts.filter(d => !(d.patientId === pid && d.appointmentId === apptId)) }
  function editRecord(rid: string) {
    const r = db.value.records.find(x => x.id === rid); if (!r) return
    const assign: Record<string, string[]> = {}, itemState: Session['itemState'] = {}
    const its = r.items?.filter(i => i.typeId) || []
    its.forEach(i => { if (i.tooth) { (assign[i.tooth] = assign[i.tooth] || []).push(i.typeId); if (i.state === 'postponed') itemState[pairKey(i.tooth, i.typeId)] = 'postponed' } else if (i.state === 'postponed') itemState[pairKey(null, i.typeId)] = 'postponed'
      // v2.7d: a mentett (régi, állapot nélküli is) tervezett tétel elvégzett – szerkesztéskor nem vár újra megerősítésre
      if (i.origin === 'planned' && i.state !== 'postponed') itemState[pairKey(i.tooth, i.typeId)] = 'done' })
    const teeth = r.items?.length ? [...new Set(r.items.map(i => i.tooth).filter((n): n is number => !!n))] : [...r.teeth]
    const types = r.items?.length ? [...new Set(its.map(i => i.typeId))] : [...r.typeIds]
    s.value = base({ recordId: r.id, sterBatch: r.sterBatch ?? null, patientId: r.patientId, appointmentId: r.appointmentId, doctorId: r.doctorId, date: r.date, time: r.time, teeth, types, assign, itemState, text: r.text, manualSurf: JSON.parse(JSON.stringify(r.surfaces || {})), planned: r.planned ? JSON.parse(JSON.stringify(r.planned)) : null,
      hasPlan: !!r.planned || !!r.items?.some(i => i.origin !== 'manual'), planItems: (r.items || []).filter(i => i.origin === 'planned').map(i => ({ tooth: i.tooth, typeId: i.typeId, surfaces: [...i.surfaces] })) })
    resetParse(); parsed.value = analyze(r.text, db.value, { dentition: dentition.value })
    const saved: Record<string, number> = {}; r.materials.forEach(m => { saved[m.item] = m.qty })
    rows.value.forEach(row => { if (!(row.id in saved)) s.value!.unchecked.push(row.id) })
    Object.entries(saved).forEach(([k, q]) => { s.value!.overrides[k] = q; if (!s.value!.extra.includes(k)) s.value!.extra.push(k) })
    // v2.14 6. pont (B-074): a mentett szakmai összefoglaló betöltődik (a ✦ jelölés az eredeti AI-szövegből), „Átír” gombbal javítható; AI-hívás nincs
    const sp = r.summary?.pro
    if (sp?.text) s.value.pro = { state: 'done', ai: sp.ai, text: sp.text, edited: sp.edited, saved: true, ...(sp.model ? { model: sp.model } : {}) }
    // v2.14 8. pont: a mentett vizit-fajta
    if (r.visitKinds?.length) s.value.visitKinds = [...r.visitKinds]
  }
  const active = computed(() => !!s.value)

  /* ---------- diktálás és értelmezés ---------- */
  function setText(v: string, delay = 250) {
    if (!s.value) return
    s.value.text = v
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => { applyParse(); saveDraft() }, delay)
  }
  /** a diktálás végén azonnali feldolgozás: az előnézet azonnal elkészül, nem vár a késleltetésre; a felismerő adatai a naplóhoz és a megjelenítéshez */
  function finishDictation(info?: DictResult) {
    const x = s.value
    if (x && info) {
      const prevConf = x.dict.toothConf || []
      x.dict = { ...x.dict, recognizer: info.recognizer === 'whisper' ? 'Whisper' : info.recognizer === 'browser' ? 'böngésző' : 'nincs', live: info.live || '', seconds: info.seconds, differs: info.differs, fallback: info.fallback, noSpeech: info.noSpeech, whisper: info.whisper, browserFinal: info.browserFinal }
      // v2.8 3. pont: a két felismerő fogszámainak összevetése (ugyanazzal a lánccal, mint a kezelés értelmezése)
      const br = (info.browserFinal || info.live || '').trim(), wh = (info.whisper || '').trim()
      const conf = info.recognizer !== 'none' && wh && br && !x.recordId ? toothConflicts(wh, br, { items: db.value.items, types: db.value.types, vocab: vocab.value, personal: dictStore().s.personal.filter(p => p.active) }).conflicts : []
      // a korábbi diktálások eltérései (megválaszolt és nyitott kérdései) megmaradnak – a szöveg továbbra is tartalmazza őket
      x.dict.toothConf = [...prevConf, ...conf.filter(c => !prevConf.some(p => p.key === c.key))]
      // az élő előnézetből (a másik felismerő szövegéből) bekerült fogak nem maradhatnak csendben kijelölve: a válaszig egyik sem
      const ct = new Set(conf.flatMap(c => [c.whisper, c.browser]))
      if (ct.size) x.teeth = x.teeth.filter(t => !ct.has(t) || !!x.assign[t]?.length || x.planItems.some(p => p.tooth === t))
    }
    // v2.25 5. pont 1a.: diktálásonként legfeljebb 3 kérdés
    if (x) { x.askN = 0; x.askLater = {} }
    if (timer) clearTimeout(timer); applyParse(); saveDraft()
    if (x) {
      const key = x.text.trim()
      if (key && !x.dict.noted.includes(key)) { x.dict.noted.push(key); useDictStore().noteUnknown(pipe.value.unknown, x.text) }
      void runAi()
    }
  }
  /* ---------- a szövegfeldolgozási lánc (spec v2.3) ---------- */
  const dictStore = () => { const d = useDictStore(); d.init(); return d }
  const vocab = computed(() => buildVocab({ items: db.value.items, types: db.value.types, statusDict: db.value.settings.statusDict }))
  const emptyPipe = (): PipeResult => ({ raw: '', text: '', cleaned: '', steps: [], flags: [], filteredOut: [], unknown: [], contentRemoved: [], complaints: [], advice: [] })
  const pipe = ref<PipeResult>(emptyPipe())
  /* ---------- v2.11c 13. pont: pontosítások (a későbbi diktálás érvényes) ---------- */
  const corrs = ref<Correction[]>([])
  /** egy mondat fogszámai és mennyiségei – ugyanazzal a lánccal, mint a kezelés feldolgozása */
  function sentFacts(sent: string) { const r = analyze(preprocess(sent, { vocab: vocab.value, contentFilter: false }).text, { items: db.value.items, types: db.value.types }); return { teeth: r.teeth, qty: r.qty, types: r.types } }
  /* ---------- v2.8 3. pont: fogszám-eltérés a két felismerő között – kérdés („Melyik fog: 26 vagy 25?”) ---------- */
  const toothQs = ref<(ToothQuestion & { what: string; answer?: number })[]>([])
  const pendingToothTypes = ref<Set<string>>(new Set())
  const pendingToothQs = computed(() => toothQs.value.filter(q => q.answer === undefined))
  /** a válasz: a tétel (művelet, felszín, anyag) a választott fogra kerül, a másikon semmi nem marad; nem lesz belőle automatikus szabály, csak naplózódik (v2.4 6. pont lánca javasolhat) */
  function answerTooth(key: string, n: number) {
    const x = s.value, q = toothQs.value.find(v => v.key === key); if (!x || !q || !validTooth(n)) return
    const prev = x.toothAns?.[key]
    x.toothAns = { ...(x.toothAns || {}), [key]: n }
    x.teeth = x.teeth.filter(t => t !== q.heard && t !== q.alt && t !== prev)
    dictStore().addLog({ source: 'auto', kind: 'fogszam-elteres', pattern: `fog:${q.heard}`, outcome: String(n), raw: x.dict.live || x.text, interpreted: pipe.value.text, final: `Melyik fog: ${q.whisper} (Whisper) vagy ${q.browser} (böngésző)? → ${n}`, live: x.dict.live || undefined, recognizer: x.dict.recognizer })
    applyParse(); saveDraft()
  }
  /* ---------- v2.4 15. pont: rövidítések ---------- */
  const macroHits = ref<MacroHit[]>([])
  /** v2.7 5. pont: rövidítés ↔ katalógustétel ütközések (forrás-jelölés, átváltás, közel azonos esetben egyetlen kérdés) */
  const macroConflicts = ref<SourceConflict[]>([])
  /** a választás (vagy átváltás) személyes szabályként megmarad (v2.4 6. pont): a kifejezés legközelebb pontosan erre illeszkedik, nem kérdez */
  function setMacroSource(c: SourceConflict, pick: 'macro' | 'item') {
    dictStore().learn(c.phrase, pick === 'macro' ? c.macroName : c.itemLabel, { scope: 'szemely', cat: 'rövidítés', source: 'javitas', stage: 'auto' })
    applyParse()
  }
  const lineKey = (h: MacroHit, i: number) => `${h.key}#${i}`
  /** a sor ténylegesen elhagyott-e (a „nélkül” szerint, a kétértelmű elhagyás döntése, illetve a visszaállítás után) */
  function lineOmitted(h: MacroHit, i: number): boolean {
    const x = s.value; if (!x) return false
    if (x.macroRestore.includes(lineKey(h, i))) return false
    if (h.ambiguousOmit && x.macroOmit[h.key] !== undefined) return x.macroOmit[h.key] === i || h.lines[i]!.omitted
    return h.lines[i]!.omitted
  }
  /** a rövidítésekből adódó tételek (fog × művelet): a fogszámos tétel a kimondott fogra, ennek hiányában a választott fogra */
  function macroPairs(): { tooth: number | null; typeId: string; macro: string }[] {
    const x = s.value; if (!x) return []
    const out: { tooth: number | null; typeId: string; macro: string }[] = []
    macroHits.value.forEach(h => h.lines.forEach((l, i) => {
      if (l.kind !== 'type' || l.missing || lineOmitted(h, i)) return
      if (isBound(l.id)) { const teeth = h.teeth.length ? h.teeth : x.macroTooth[h.key] ? [x.macroTooth[h.key]!] : []; teeth.forEach(n => out.push({ tooth: n, typeId: l.id, macro: h.name })) }
      else out.push({ tooth: null, typeId: l.id, macro: h.name })
    }))
    return out
  }
  /** a rövidítés anyagai: alapmennyiség (a diktált szám felülírja, a „plusz N” hozzáadódik) */
  const macroMats = computed<Record<string, { qty: number; macro: string }>>(() => {
    const out: Record<string, { qty: number; macro: string }> = {}
    macroHits.value.forEach(h => h.lines.forEach((l, i) => { if (l.kind === 'mat' && !l.missing && !lineOmitted(h, i)) out[l.id] = { qty: (out[l.id]?.qty || 0) + (l.qty || 1), macro: h.name } }))
    return out
  })
  const macroOf = (tooth: number | null, typeId: string) => macroPairs().find(p => p.typeId === typeId && (p.tooth === tooth || p.tooth === null))?.macro
  function setMacroTooth(key: string, n: number) { const x = s.value; if (!x) return; x.macroTooth[key] = n; applyParse() }
  function setMacroOmit(key: string, idx: number) { const x = s.value; if (!x) return; x.macroOmit[key] = idx; applyParse() }
  function restoreMacroLine(h: MacroHit, i: number) { const x = s.value; if (!x) return; if (!x.macroRestore.includes(lineKey(h, i))) x.macroRestore.push(lineKey(h, i)); applyParse() }
  /* ---------- v2.4 6. pont: a tanult szabály első alkalmazása (fogszám / művelet / anyag) jelölést kap és visszavonható ---------- */
  /** v2.5 4. pont: a most lefutott értelmezési szabályok (applyParse tölti) */
  const interpApplied = ref<InterpRule[]>([])
  const learnedApplied = computed(() => {
    const d = dictStore(), seen = new Set<string>()
    const word = pipe.value.steps.filter(st => st.kind === 'personal').map(st => d.s.personal.find(p => (st.rule ? p.id === st.rule : p.from === st.from && p.to === st.to))).filter((p): p is NonNullable<typeof p> => !!p && !seen.has(p.id) && (seen.add(p.id), true))
      .map(p => ({ rule: p as { id: string; from: string; to: string; uses?: number; cat?: string }, first: (p.uses || 0) === 0, risky: isRiskyCat(p.cat), interp: false }))
    // az értelmezési szabály mindig fogszámot, műveletet vagy anyagot (mennyiségét) módosít: az első alkalmazáskor jelölést kap
    const ip = interpApplied.value.map(r => ({ rule: r as { id: string; from: string; to: string; uses?: number; cat?: string }, first: (r.uses || 0) === 0, risky: true, interp: true }))
    return [...word, ...ip]
  })
  function undoLearned(ruleId: string) { const x = s.value; if (!x) return; if (!x.undoRules.includes(ruleId)) x.undoRules.push(ruleId); applyParse() }
  /* ---------- v2.5 4. pont: értelmezési javítás tanulása (a javítás maga a jóváhagyás) ---------- */
  const itemOf = (id: string) => db.value.items.find(i => i.id === id)
  const kwOf = (id: string) => { const it = itemOf(id); return it ? [...(it.kw || []), norm(it.name).split(' ')[0]! + '*'] : [] }
  /** szabály a javításból; csak diktált szövegnél és új kezelésnél; ütközésnél a legutóbbi érvényes, a program jelzi */
  function learnInterp(x: Parameters<ReturnType<typeof useDictStore>['learnInterp']>[0]): InterpRule | null {
    const st = s.value; if (!st || st.recordId || !st.text.trim()) return null
    const r = dictStore().learnInterp(x); if (!r) return null
    st.learnedHere = [...new Set([...(st.learnedHere || []), r.rule.id])]
    useUiStore().toast(r.conflict ? `Ütköző javítás: „${r.rule.from}” korábban → ${r.conflict}, most → ${r.rule.to} (a legutóbbi érvényes).` : `Megjegyeztem: „${r.rule.from}” → ${r.rule.to} – a következő diktálástól magától így értelmezem.`)
    return r.rule
  }
  /** kézzel javított mennyiség (vagy a ⚠ sorban választott mennyiség / anyag): a tételt említő mondatrészből szabály */
  function learnQty(id: string, qty: number, cat: 'mennyiség' | 'anyag' = 'mennyiség') {
    const st = s.value; if (!st) return
    const it = itemOf(id); if (!it) return
    const ruleId = st.interpItem?.[id]
    if (ruleId) { const r = dictStore().s.interp.find(v => v.id === ruleId); if (r) { r.qty = qty; r.to = `${it.name} ${qty} ${it.unit}`; return } }
    const phrase = clauseWithKw(pipe.value.text, kwOf(id)); if (!phrase) return
    learnInterp({ phrase, cat, item: id, qty, from: phrase, to: `${it.name} ${qty} ${it.unit}` })
  }
  /** v2.6 2. pont 2.: a tervezett kezelések és csomagjuk anyagainak kulcsszavai (ékezet nélkül) */
  function planWords(): string[] {
    const x = s.value; if (!x) return []
    const tids = [...new Set(x.planItems.map(p => p.typeId))]
    const out: string[] = []
    tids.forEach(id => { const t = db.value.types.find(v => v.id === id); if (!t) return; (t.kw || []).forEach(k => out.push(norm(k).replace(/\*$/, ''))); t.mats.forEach(m => (db.value.items.find(i => i.id === m.item)?.kw || []).forEach(k => out.push(norm(k).replace(/\*$/, '')))) })
    return out.filter(w => w.length >= 5)
  }
  /**
   * v2.15 2. pont (B-077): a nézet (és a jelvény) az utolsó felismert mondat fajtáját követi akkor is, ha a szöveg nem a diktálás útvonalán
   * (routeTail) változott (gépelés, javítás, újrafeldolgozás): csak ha az utolsó felismert mondat új; a parodontális nézetet nem írja felül.
   */
  function syncView() {
    const x = s.value; if (!x || x.mode !== 'treat' || x.recordId || x.view === 'perio') return
    const ctx = routeCtx()
    let st = (x.view0 ?? 'treat') === 'status'
    let last: { key: string; kind: VisitKind } | null = null
    splitSentences(x.text).forEach((sent, i) => {
      const k = classifySentence(sent, ctx, false, { status: st })
      st = nextStatusCtx(k, st)
      const kind: VisitKind | null = k === 'status' || k === 'statusIn' ? 'status' : k === 'treat' || k === 'treatIn' ? 'treat' : null
      if (kind) last = { key: `${i}:${sent}`, kind }
    })
    const l = last as { key: string; kind: VisitKind } | null
    if (!l || x.viewSrc === l.key) return
    x.viewSrc = l.key
    x.view = l.kind
  }
  function applyParse() {
    if (!s.value) return
    const x = s.value
    const d = dictStore()
    // kitaláció-szűrő: a bővítések a kódtáblák között szerkeszthetők
    pipe.value = preprocess(rawPre227b(x.text), { personal: d.s.personal.filter(p => !x.undoRules.includes(p.id)), filterList: d.s.extraFilter.length ? [...DEFAULT_HALLU_LIST, ...d.s.extraFilter] : undefined, vocab: vocab.value, threshold: d.s.prefs.threshold, picks: x.picks, ...(x.recordId ? {} : { materials: db.value.items, types: db.value.types }), seconds: x.dict.seconds || undefined, prefer: planWords() })
    // v2.4 15. pont: a rövidítések felismerése az értelmezés előtt; a név és az elhagyó kifejezés a parsernek átadott szövegből kimarad
    // v2.11c 13. pont 3.: több diktálás – a későbbi pontosítás érvényes („nem, a 37-es”, „mégis három ampulla”); a pontosító mondat kikerül
    // v2.27b 3. pont: a célzott szöveg-előkészítés (tejfog, ige, felsorolt fogak, önjavítás, jövő idő, szinonimák); B-158: a paro-szakasz mondatai nem kezelési szöveg
    // v2.28 2. pont: a római számmal mondott fokozat („III. fokozat”)
    let pt = rewrite228(rewrite227b(pipe.value.text))
    if (perioOn(db.value)) { const dp = dropPerio(routeDictation(pt, routeCtx(), { perioOn: true }).segs); if (dp !== null) pt = dp }
    const corr = x.recordId ? { text: pt, toothSub: {}, qty: {}, list: [] as Correction[] } : corrections(pt, sentFacts)
    corrs.value = corr.list
    const mres = findMacros(corr.text, d.s.macros, { types: db.value.types, items: db.value.items }, { threshold: THRESHOLDS[d.s.prefs.threshold || 'medium'] })
    macroHits.value = mres.hits
    macroConflicts.value = mres.conflicts
    // v2.11 4. és 7. pont: kétértelmű mondat (pl. „három hatos injekció”) jelöltjei az előjegyzés, a csomag, a rögzített fogak és a szokásos mennyiség alapján;
    // a választás (válasz › megjegyzett választás › győztes) a szövegen érvényesül; előjegyzés nélkül a mostani működés marad
    const hits0 = x.recordId ? [] : findAmbiguities(mres.text, { items: db.value.items, types: db.value.types, planItems: x.planItems, teeth: analyze(mres.text, db.value).teeth })
    ambHits.value = hits0
    let ptext = mres.text
    hits0.forEach(h => { ptext = applyAmbText(ptext, h, effectiveChoice(h, x.ambAns || {}, d.s.ambChoices || {})) })
    // v2.12c 11. pont 3.: a státusz-mondat („18 és 28 hiányzik, 16 korona, a többi ép”, „13-tól 23-ig ép”) nem jelöl ki kezelést, anyagot sem von le –
    // a fogállapot-változások közé kerül, vázlatként; a kezelés és a lelet egy mondatban („37 szuvas, tömés”) mindkettőként rögzül
    // v2.15 1. pont (B-076): a besorolás mondatonként, a kiinduló nézetből (státuszfelvétel időpontnál státusz) indul; a „Státuszfelvétel.” szóbeli jelzés
    // (az alapszótár „Állapotfelmérés”-re írja) státusz-jelzés – tervezett státuszfelvételnél nem lesz belőle „Állapotfelmérés, kontroll” tétel
    const stCmd = pipe.value.steps.some(st => st.kind === 'base' && /^statusz/.test(norm(st.from || '')) && /^allapotfelmer/.test(norm(st.to || '')))
    if (stCmd) ptext = ptext.replace(/(^|[.!?;]\s+)(?:az\s+)?[aá]llapotfelm[eé]r[eé]s\s*([.!?;]|$)/giu, (_m, pre: string) => `${pre}státuszfelvétel.`)
    const statusPlanned = x.planItems.some(p => kindOfType(p.typeId) === 'status')
    const sp = splitStatus(ptext, routeCtx(), { status: (x.view0 ?? x.view) === 'status' })
    ptext = sp.treat
    // v2.18 (B-089): terv nélkül is a kimondott „Státuszfelvétel” Státuszfelvétel tételt hoz (lent) – nem „Állapotfelmérés, kontroll”-t
    statusSaid.value = sp.cmds.includes('statusIn')
    syncView()
    const stS = statusOfSentences(sp.status, db.value.settings.statusDict, dentition.value)
    dictRest.value = stS.rest
    parsed.value = analyze(ptext, db.value, { dentition: dentition.value })
    hits0.forEach(h => { if (effectiveChoice(h, x.ambAns || {}, d.s.ambChoices || {}) === 'dec') { const c = h.cands.find(v => v.id === 'dec'); if (c?.qty !== undefined) parsed.value.qty[h.item] = c.qty } })
    Object.entries(corr.qty).forEach(([id, q]) => { if (parsed.value.qty[id] !== undefined || db.value.items.some(i => i.id === id)) parsed.value.qty[id] = q })
    itemParse.value = analyzeItems(ptext, db.value, { dentition: dentition.value, planned: x.planItems.map(p => p.typeId), unknown: pipe.value.unknown, wiseSaid: /bolcsesseg/.test(norm(x.text)) })
    // B-159: a bölcsességfog (tejfog, nehéz, sebészi) foghúzás-tétele mellett ugyanazon a fogon nincs általános foghúzás
    { const before = itemParse.value.done.some(d => d.typeId === 'huzas'); itemParse.value.done = dedupeExtraction(itemParse.value.done)
      if (before && !itemParse.value.done.some(d => d.typeId === 'huzas')) { parsed.value.types = parsed.value.types.filter(t => t !== 'huzas'); itemParse.value.doneTypes = itemParse.value.doneTypes.filter(t => t !== 'huzas') } }
    if (itemParse.value.absorbed) parsed.value.types = parsed.value.types.filter(t => !itemParse.value.absorbed!.includes(t))
    // B-176: a díj nélküli ideiglenes zárás anyaga látszik (a tétel csomagja nélkül is) – fogankénti egy adag
    if (itemParse.value.tempFree && parsed.value.qty.ideig === undefined && db.value.items.some(i => i.id === 'ideig')) parsed.value.qty.ideig = itemParse.value.tempFree.length + itemParse.value.done.filter(p => isTempFill(db.value.types.find(t => t.id === p.typeId))).length
    // v2.19b (gyűjtő v2.19 3. pont): a tagadott műveletek / anyagok; 6. pont 6., 8. pont 2.: a „tömés” szó nélkül / befejezett alakból következtetett tételek
    negated.value = negatedFacts(ptext, db.value)
    inferred.value = inferredPairs(ptext, db.value)
    parseText.value = ptext
    // a rövidítés tételei normál sorként jelennek meg („rövidítésből: …” jelöléssel)
    macroPairs().forEach(p => { if (!itemParse.value.done.some(q => q.tooth === p.tooth && q.typeId === p.typeId)) itemParse.value.done.push({ tooth: p.tooth, typeId: p.typeId }) })
    macroPairs().forEach(p => { if (p.tooth && !parsed.value.teeth.includes(p.tooth)) parsed.value.teeth.push(p.tooth); if (!parsed.value.types.includes(p.typeId)) parsed.value.types.push(p.typeId) })
    if (macroPairs().length) itemParse.value.doneTypes = [...new Set([...itemParse.value.doneTypes, ...macroPairs().map(p => p.typeId)])]
    // v2.16 (B-082): a kimondott „Státuszfelvétel” a tervezett státuszfelvétel tételt elvégzetté teszi (nem jön létre második tétel);
    // kimondás nélkül a diktált fogállapot nem teszi magától elvégzetté (megerősítésre vár), terv nélkül pedig nem keletkezik tétel
    if (statusSaid.value && statusPlanned) x.planItems.filter(p => kindOfType(p.typeId) === 'status').forEach(p => {
      if (!itemParse.value.done.some(q => q.typeId === p.typeId && q.tooth === p.tooth)) itemParse.value.done.push({ tooth: p.tooth, typeId: p.typeId })
      if (!itemParse.value.doneTypes.includes(p.typeId)) itemParse.value.doneTypes.push(p.typeId)
    })
    // v2.18 (B-089): terv nélkül a kimondott „Státuszfelvétel” (és rokon alakjai) Státuszfelvétel tételt hoz létre, elvégzettként
    if (statusSaid.value && !statusPlanned) {
      const st = statusTypeId()
      if (st && !itemParse.value.done.some(q => q.typeId === st)) itemParse.value.done.push({ tooth: null, typeId: st })
      if (st && !itemParse.value.doneTypes.includes(st)) itemParse.value.doneTypes.push(st)
      if (st && !parsed.value.types.includes(st)) parsed.value.types.push(st)
    }
    const ip = itemParse.value
    // a csak javaslatként említett fog és művelet nem elvégzett kezelés (12. pont)
    parsed.value.teeth = parsed.value.teeth.filter(t => !ip.suggestOnlyTeeth.includes(t))
    if (ip.suggested.length) {
      parsed.value.types = parsed.value.types.filter(t => ip.doneTypes.includes(t))
    }
    // fogállapot-változás a diktálásból (4. pont): csak a kimondott fogakra
    // v2.11 2. pont (b), (e): a leletszó (szuvas, törött, mozgatható, retineált…) kezelés közben is fogállapot; a híd köztes tagja hídtag
    dictStatus.value = treatStatus(ptext, db.value.settings.statusDict, db.value, dentition.value)
    Object.entries(stS.teeth).forEach(([n, l]) => { dictStatus.value[n] = [...new Set([...(dictStatus.value[n] || []), ...l])] })
    // B-154 (6. pont 3c.): a kimondott BNO-diagnózis nem új fogállapot, ha ugyanarra a fogra kezelés is elhangzott
    const dxTeeth = itemParse.value.done.map(p => p.tooth).filter((n): n is number => !!n)
    if (dxTeeth.length && maskBno(ptext + ' ' + sp.status.join(' ')) !== ptext + ' ' + sp.status.join(' ')) {
      const a = treatStatus(maskBno(ptext), db.value.settings.statusDict, db.value, dentition.value), b = statusOfSentences(sp.status.map(maskBno), db.value.settings.statusDict, dentition.value).teeth
      dxTeeth.forEach(n => { const l = [...new Set([...(a[n] || []), ...(b[n] || [])])]; if (l.length) dictStatus.value[n] = l; else delete dictStatus.value[n] })
    }
    // a csak állapotként említett fog (pl. „16-os hiányzik”) nem kezelt fog
    const doneTeeth = new Set(ip.done.map(d => d.tooth))
    const statusOnly = Object.keys(dictStatus.value).map(Number).filter(n => !doneTeeth.has(n))
    parsed.value.teeth = parsed.value.teeth.filter(t => !statusOnly.includes(t))
    // v2.22 4. pont 1.: a híd pótolt fogára számított ideiglenes korona foga is kezelt fog
    doneTeeth.forEach(n => { if (n && !parsed.value.teeth.includes(n)) parsed.value.teeth.push(n) })
    // v2.5 4. pont: a tanult értelmezési szabályok („kifejezés → tétel / anyag / fogszám / mennyiség”) – az ebben a kezelésben
    // tanultak itt még nem futnak (a következő diktálástól érvényesek), a visszavontak sem
    const ruleSub: Record<number, number> = {}
    if (!x.recordId) {
      const hits = matchRules(pipe.value.text, d.s.interp, [...x.undoRules, ...(x.learnedHere || [])])
      hits.forEach(r => {
        if ((r.cat === 'mennyiség' || r.cat === 'anyag') && r.item && r.qty !== undefined && db.value.items.some(i => i.id === r.item)) { parsed.value.qty[r.item] = r.qty; confirmRow(r.item) }
        else if (r.cat === 'fogszám' && r.fromTooth && r.tooth && (parsed.value.teeth.includes(r.fromTooth) || itemParse.value.done.some(p => p.tooth === r.fromTooth))) ruleSub[r.fromTooth] = r.tooth
        else if (r.cat === 'művelet' && r.typeId && db.value.types.some(t => t.id === r.typeId)) {
          const t = r.tooth ?? null
          if (!itemParse.value.done.some(p => p.tooth === t && p.typeId === r.typeId)) itemParse.value.done.push({ tooth: t, typeId: r.typeId })
          if (!itemParse.value.doneTypes.includes(r.typeId)) itemParse.value.doneTypes.push(r.typeId)
          if (t && !parsed.value.teeth.includes(t)) parsed.value.teeth.push(t)
          if (!parsed.value.types.includes(r.typeId)) parsed.value.types.push(r.typeId)
        }
      })
      interpApplied.value = hits.filter(r => r.cat !== 'fogszám' || ruleSub[r.fromTooth!] !== undefined)
      x.seenRules = [...new Set([...(x.seenRules || []), ...interpApplied.value.map(r => r.id), ...pipe.value.steps.filter(st => st.kind === 'personal').map(st => st.rule || d.s.personal.find(p => p.from === st.from && p.to === st.to)?.id).filter((v): v is string => !!v)])]
    } else interpApplied.value = []
    // v2.8 3. pont: a két felismerő eltérő fogszáma – kérdés; válaszig a tétel fogszáma üres, válasz után a tétel a választott fogra kerül
    const heardTeeth = [...new Set([...parsed.value.teeth, ...itemParse.value.done.map(p => p.tooth).filter((n): n is number => !!n)])]
    const qs = toothQuestions(x.dict.toothConf || [], heardTeeth)
    const { sub: ansSub, pending: pendingT } = resolveToothQs(qs, x.toothAns)
    const tnm = (id: string) => db.value.types.find(t => t.id === id)?.name.split(',')[0] || id
    toothQs.value = qs.map(q => {
      const ops = [...new Set(itemParse.value.done.filter(p => p.tooth === q.heard).map(p => tnm(p.typeId)))], sf = parsed.value.surfaces[q.heard] || []
      return { ...q, what: ops.length ? `${ops.join(', ')}${sf.length ? ' (' + SURFACE_ORDER.filter(v => sf.includes(v)).join('') + ')' : ''}` : '', answer: x.toothAns?.[q.key] }
    })
    pendingToothTypes.value = new Set(itemParse.value.done.filter(p => p.tooth !== null && pendingT.has(p.tooth)).map(p => p.typeId))
    // ⚠ jóváhagyott fogcsere (15. pont): a diktált fogszám helyett a választott fog (a tanult fogszám-szabály is ide kerül, a választás az erősebb)
    const sub = { ...corr.toothSub, ...ruleSub, ...ansSub, ...x.toothSub }
    // v2.11c 13. pont: a pontosítással lecserélt fog (ha nem kézzel / tervből jelölt) nem marad kijelölve
    const corrFrom = Object.keys(corr.toothSub).map(Number)
    if (corrFrom.length) x.teeth = x.teeth.filter(t => !corrFrom.includes(t) || !!x.assign[t]?.length || x.planItems.some(p => p.tooth === t))
    if (Object.keys(sub).length) {
      const m = (n: number) => sub[n] ?? n
      parsed.value.teeth = [...new Set(parsed.value.teeth.map(m))].sort((a, b) => a - b)
      const sf: SurfaceMap = {}; Object.entries(parsed.value.surfaces).forEach(([n, v]) => { sf[m(Number(n))] = v }); parsed.value.surfaces = sf
      itemParse.value = { ...ip, done: ip.done.map(p => ({ ...p, tooth: p.tooth ? m(p.tooth) : p.tooth })), suggested: ip.suggested.map(p => ({ ...p, tooth: p.tooth ? m(p.tooth) : p.tooth })) }
    }
    if (pendingT.size) {
      const ipx = itemParse.value, nul = (n: number | null) => (n !== null && pendingT.has(n) ? null : n)
      parsed.value.teeth = parsed.value.teeth.filter(t => !pendingT.has(t))
      itemParse.value = { ...ipx, done: ipx.done.map(p => ({ ...p, tooth: nul(p.tooth) })), suggested: ipx.suggested.map(p => ({ ...p, tooth: nul(p.tooth) })) }
      x.teeth = x.teeth.filter(t => !pendingT.has(t))
    }
    // B-050: az érvénytelen fogszámú (fog nélküli, jelölt) tétel a fogválasztó kérdésre adott fogra kerül
    const la = x.looseTooth || {}
    if (Object.keys(la).length) {
      itemParse.value = { ...itemParse.value, done: itemParse.value.done.map(p => (p.tooth === null && p.invalid !== undefined && la[p.invalid] ? { tooth: la[p.invalid]!, typeId: p.typeId } : p)) }
      Object.values(la).forEach(n => { if (!parsed.value.teeth.includes(n)) parsed.value.teeth.push(n) })
    }
    // v2.25 5. pont 1., 1a. (B-133, B-141): a fog nélkül mondott művelet foga: az orvos válasza, különben az egyetlen illő előjegyzett tétel (kérdés nélkül); egyébként kérdés
    // v2.28 2. pont: a bölcsességfog-eltávolítás fokozat-kérdésére adott válasz (a fog-kérdés előtt és után is)
    const wg = x.wiseGrade || {}, gradeAll = () => { if (!x.recordId && Object.keys(wg).length) itemParse.value = { ...itemParse.value, done: itemParse.value.done.map(p => gradeOf(p, wg)) } }
    gradeAll()
    planMarks.length = 0
    if (!x.recordId) {
      const at = x.askTooth || {}, fix = <T extends { tooth: number | null; typeId: string; invalid?: number }>(p: T, pre: string): T => {
        if (p.tooth !== null || p.invalid !== undefined || !isBound(p.typeId) || (!pre && pendingToothTypes.value.has(p.typeId))) return p
        // v2.30b (2. pont 2.): az egyetlen előjegyzett fog csak akkor kerül be kérdés nélkül, ha a kezeléshez illő fogtípus (díjlista érvényességi adata,
        // a páciens kora) is ezt adja – „következtetve” jelöléssel, visszavonhatóan; különben kérdés marad
        const pl = plannedTeeth(p.typeId), mk = 'terv:' + pre + p.typeId
        let n = at[pre + p.typeId] ?? null
        if (n === null && pl.length === 1 && !x.inferOff?.[mk] && planToothFits(db.value.types, p.typeId, pl[0]!, patientAge(), db.value.settings.primaryAgeLimit ?? 14)) {
          n = pl[0]!; const ty = resolveForTooth(db.value.types, p.typeId, n)
          planMarks.push({ key: mk, kind: pre ? 'kov' : 'fog', src: 'előjegyzés', label: `${tnm(p.typeId)}: ${n}. fog`, pairs: [(pre ? 'next:' : '') + `${n}:${ty}`] })
        }
        return n ? { ...p, tooth: n, typeId: resolveForTooth(db.value.types, p.typeId, n) } : p
      }
      const d0 = itemParse.value.done, done = d0.map(p => fix(p, '')).filter((p, i, l) => l.findIndex(q => q.tooth === p.tooth && q.typeId === p.typeId && q.invalid === p.invalid) === i)
      itemParse.value = { ...itemParse.value, done, suggested: itemParse.value.suggested.map(p => fix(p, 'next:')) }
      done.forEach(p => { if (p.tooth && !parsed.value.teeth.includes(p.tooth)) parsed.value.teeth.push(p.tooth); if (!parsed.value.types.includes(p.typeId)) parsed.value.types.push(p.typeId) })
      gradeAll()
      if (Object.keys(wg).length) { const b = wiseBaseId(), l = itemParse.value.done; l.forEach(p => { if (!parsed.value.types.includes(p.typeId)) parsed.value.types.push(p.typeId) }); if (b && !l.some(p => p.typeId === b)) parsed.value.types = parsed.value.types.filter(t => t !== b) }
    }
    // B-054: a diktálásból (nem kézzel / tervből) kijelölt fogak és kezelések a szöveg aktuális állapotát követik –
    // ami kikerült a szövegből, kikerül a kezelésből is; a kézi (fogtérkép, tétel hozzáadása) és a tervezett fogak / tételek megmaradnak
    const pT = new Set(parsed.value.teeth), pTy = new Set(parsed.value.types)
    const manualT = (t: number) => !!x.assign[t]?.length || x.planItems.some(p => p.tooth === t)
    const manualTy = (id: string) => Object.values(x.assign).some(a => a.includes(id)) || x.planItems.some(p => p.typeId === id)
    const goneT = (x.dictTeeth || []).filter(t => !pT.has(t) && !manualT(t))
    const goneTy = (x.dictTypes || []).filter(id => !pTy.has(id) && !manualTy(id))
    if (goneT.length) x.teeth = x.teeth.filter(t => !goneT.includes(t))
    if (goneTy.length) x.types = x.types.filter(id => !goneTy.includes(id))
    const dT = (x.dictTeeth || []).filter(t => pT.has(t) && x.teeth.includes(t)), dTy = (x.dictTypes || []).filter(id => pTy.has(id) && x.types.includes(id))
    parsed.value.teeth.forEach(t => { if (!x.rmTeeth.includes(t) && !x.teeth.includes(t)) { x.teeth.push(t); dT.push(t) } })
    parsed.value.types.forEach(t => { if (!x.rmTypes.includes(t) && !x.types.includes(t)) { x.types.push(t); dTy.push(t) } })
    x.dictTeeth = [...new Set(dT)]; x.dictTypes = [...new Set(dTy)]
    if (parsed.value.teeth.length) x.focusTooth = parsed.value.teeth[parsed.value.teeth.length - 1]!
    else if (x.focusTooth !== null && !x.teeth.includes(x.focusTooth)) x.focusTooth = x.teeth[0] ?? null
    inferPlan.value = [...planMarks]
    autoRules()
    autoInfer()
  }
  /* ---------- v2.30b (gyűjtő v2.30 2. pont): előbb következtet, csak utána kérdez ---------- */
  const planMarks: InferMark[] = []
  const inferPlan = ref<InferMark[]>([])
  const patientAge = () => { const x = s.value, pt = x && db.value.patients.find(v => v.id === x.patientId); return pt?.birth ? ageOn(pt.birth, x!.date) : null }
  let inferring = false
  /** 2., 4.: a kérdés helyett adott válasz – az előjegyzett fokozat, illetve a tanult válasz (2 egyező válasz után); csak a kérdés saját választási körén belül */
  function autoInfer() {
    const x = s.value; if (!x || x.recordId || inferring) return
    inferring = true
    try {
      for (let k = 0; k < 4; k++) {
        const d = dictStore(), off = x.inferOff || {}
        let hit: { q: Ask; ans: string; mark: InferMark } | null = null
        for (const q of asks.value as Ask[]) {
          if (!learnable(q.key)) continue
          const qt = qtypeOf(q.key), wb = wiseBaseId()
          if (qt === 'fokozat?' && wb && !off['terv:' + q.key]) {
            const tooth = Number(q.key.split(':')[1]) || null
            const pv = [...new Set(x.planItems.filter(p => (p.typeId === wb || db.value.types.find(t => t.id === p.typeId)?.variantOf === wb) && (p.tooth === null || tooth === null || p.tooth === tooth)).map(p => p.typeId))]
            if (pv.length === 1 && q.choices.some(c => c.id === pv[0])) { hit = { q, ans: pv[0]!, mark: { key: 'terv:' + q.key, kind: 'fokozat', src: 'előjegyzés', label: `${q.title.replace(/ – melyik fokozat\?$/, '')}: ${q.choices.find(c => c.id === pv[0])!.label}`, pairs: tooth ? [`${tooth}:${pv[0]}`] : [], undo: { wiseGrade: String(tooth ?? 0) } } }; break }
          }
          if (off['tanult:' + q.key]) continue
          const r = learnedAnswer(d.s.answers, qt, q.heard); if (!r) continue
          const ok = q.pick === 'tooth' ? validTooth(Number(r.answer)) && (!q.teeth || q.teeth.includes(Number(r.answer))) && !q.warn : q.choices.some(c => c.id === r.answer)
          if (!ok) continue
          const typeIds = q.hold?.typeIds || [], n = Number(r.answer)
          const pairs = qt === 'fokozat?' ? [`${Number(q.key.split(':')[1]) || 'null'}:${r.answer}`] : typeIds.map(id => (qt === 'kov?' ? 'next:' : '') + `${n}:${resolveForTooth(db.value.types, id, n)}`)
          hit = { q, ans: r.answer, mark: { key: 'tanult:' + q.key, kind: qt === 'fog?' ? 'fog' : qt === 'kov?' ? 'kov' : 'fokozat', src: 'tanult válasz', label: `${q.title.replace(/ – melyik (fog|fokozat)\?$/, '')}: ${r.label || r.answer}`, pairs, undo: qt === 'fokozat?' ? { wiseGrade: q.key.split(':')[1] } : { askTooth: qt === 'kov?' ? typeIds.map(id => 'next:' + id) : typeIds } } }
          r.uses = (r.uses || 0) + 1; r.lastUsed = new Date().toISOString()
          break
        }
        if (!hit) break
        x.inferKept = { ...(x.inferKept || {}), [hit.mark.key]: hit.mark }
        lastAsk[hit.q.key] = hit.q.heard
        hit.q.run(hit.ans)
      }
    } finally { inferring = false }
  }
  /** 7.: a kérdés nélkül bekerült értékek (a tétel „következtetve” jelölése és a kérdésblokk összesítő sora) */
  const inferredMarks = computed<InferMark[]>(() => {
    const x = s.value; if (!x || x.recordId) return []
    return [...inferPlan.value, ...Object.values(x.inferKept || {}), ...netInfer.value.marks]
  })
  const inferLine = computed(() => inferSummary(inferredMarks.value))
  /** 7.: egy koppintással visszavonható – a helyére a kérdés (vagy a háló sora) kerül, és újraértelmezéskor sem jön vissza */
  function undoInfer(key: string) {
    const x = s.value; if (!x) return
    const m = inferredMarks.value.find(v => v.key === key); if (!m) return
    x.inferOff = { ...(x.inferOff || {}), [key]: true }
    if (x.inferKept?.[key]) { const l = { ...x.inferKept }; delete l[key]; x.inferKept = l }
    if (m.undo?.askTooth && x.askTooth) { const a = { ...x.askTooth }; m.undo.askTooth.forEach(k => delete a[k]); x.askTooth = a }
    if (m.undo?.wiseGrade !== undefined && x.wiseGrade) { const g = { ...x.wiseGrade }; delete g[m.undo.wiseGrade]; x.wiseGrade = g }
    // a visszavont tanult válasz nem érvényes tovább (újra két egyező válasz kell)
    if (m.src === 'tanult válasz') { const qk = key.replace(/^tanult:/, ''), q = lastAsk[qk]; if (q) suspendAnswer(dictStore().s.answers, qtypeOf(qk), q) }
    applyParse(); saveDraft()
  }
  /** a kérdések hallott alakja (a tanult válasz felfüggesztéséhez) */
  const lastAsk: Record<string, string> = {}
  /** az előjegyzett (ehhez a kezeléshez előre beírt) fogak az adott művelethez */
  const plannedTeeth = (typeId: string) => {
    const base = (id: string) => { const t = db.value.types.find(v => v.id === id); return t?.variantOf || id }
    return [...new Set((s.value?.planItems || []).filter(p => p.tooth && base(p.typeId) === base(typeId)).map(p => p.tooth!))]
  }
  /** kézi felülbírálat: a levett fogat vagy kezelést újraértelmezéskor nem jelöli vissza */
  function toggleTooth(n: number) {
    const x = s.value; if (!x) return
    x.dictTeeth = (x.dictTeeth || []).filter(t => t !== n)
    if (x.teeth.includes(n)) { if (parsed.value.teeth.includes(n)) logCorrection('fog', `levett fog: ${n}`, `${n}`); x.teeth = x.teeth.filter(t => t !== n); if (!x.rmTeeth.includes(n)) x.rmTeeth.push(n); if (x.focusTooth === n) x.focusTooth = x.teeth[0] ?? null }
    else { x.teeth.push(n); x.rmTeeth = x.rmTeeth.filter(t => t !== n); x.focusTooth = n }
  }
  function focus(n: number) { if (s.value) s.value.focusTooth = n }
  function toggleType(id: string) {
    const x = s.value; if (!x) return
    x.dictTypes = (x.dictTypes || []).filter(t => t !== id)
    if (x.types.includes(id)) { x.types = x.types.filter(t => t !== id); if (!x.rmTypes.includes(id)) x.rmTypes.push(id) }
    else { x.types.push(id); x.rmTypes = x.rmTypes.filter(t => t !== id) }
  }

  /* ---------- felszínek ---------- */
  const surfaces = computed<SurfaceMap>(() => {
    const x = s.value; if (!x) return {}
    const out: SurfaceMap = {}
    const orphanTarget = x.focusTooth ?? (x.teeth.length === 1 ? x.teeth[0] : null)
    x.teeth.forEach(n => {
      const set = new Set<Surface>([...(parsed.value.surfaces[n] || []), ...(x.manualSurf[n] || [])])
      // v2.4 8. pont: a terv nem töltődik be az eredménybe, de a tervezett fogon diktált kezelés a tervezett felszíneket kapja, ha felszín nem hangzott el
      if (!set.size && x.planned?.surfaces[n]?.length && !(x.rmSurf[n] || []).length) x.planned.surfaces[n]!.forEach(sf => set.add(sf))
      if (n === orphanTarget) parsed.value.orphanSurfaces.forEach(sf => set.add(sf))
      ;(x.rmSurf[n] || []).forEach(sf => set.delete(sf))
      out[n] = SURFACE_ORDER.filter(sf => set.has(sf))
    })
    return out
  })
  function toggleSurface(n: number, sf: Surface) {
    const x = s.value; if (!x) return
    if (!x.teeth.includes(n)) toggleTooth(n)
    const has = surfaces.value[n]?.includes(sf)
    const add = (m: SurfaceMap) => { m[n] = [...new Set([...(m[n] || []), sf])] }
    const rem = (m: SurfaceMap) => { m[n] = (m[n] || []).filter(v => v !== sf) }
    if (has) { rem(x.manualSurf); add(x.rmSurf) } else { add(x.manualSurf); rem(x.rmSurf) }
  }
  const needsSurface = computed(() => !!s.value?.types.some(id => db.value.types.find(t => t.id === id)?.needsSurface))
  /** B-065: a figyelmeztetés a fog aktuális tételeiből számolódik (a törölt tétel – és a Visszavonás – azonnal hat): csak az a fog érintett, amelyen van elvégzett / tervezett, felszínt igénylő tétel */
  const missingSurface = computed(() => (needsSurface.value && s.value ? s.value.teeth.filter(n => !surfaces.value[n]?.length && items.value.some(i => i.tooth === n && ['done', 'planned'].includes(i.state) && db.value.types.find(t => t.id === i.typeId)?.needsSurface)) : []))
  /** a foglaláskor tervezett felszíneken túl kezelt felszínek („kezelés közben bővítve”) */
  const extendedTeeth = computed(() => {
    const p = s.value?.planned; if (!p) return [] as number[]
    return (s.value?.teeth || []).filter(n => (surfaces.value[n] || []).some(sf => !(p.surfaces[n] || []).includes(sf)) && (p.teeth.includes(n)))
  })
  const offDentition = computed(() => (s.value ? s.value.teeth.filter(n => parsed.value.offDentition.includes(n)) : []))

  /* ---------- kezelési tételek: fog × művelet (2. pont) ---------- */
  const items = computed<SItem[]>(() => {
    const x = s.value; if (!x) return []
    // v2.11 2. pont (e): a tartományra vonatkozó tétel (híd) egy sor a tartomány első fogán, tagonkénti díjjal
    // v2.15 3. pont (B-078): a fog nélküli tervezett tétel a diktált foggal töltődik ki (nem lesz mellette új, dupla díjú tétel)
    return spanItems(assembleItems({ said: parsed.value.teeth, planItems: planFill.value.plan, dictDone: itemParse.value.done, assign: x.assign, teeth: x.teeth, types: x.types, rmPairs: x.rmPairs, itemState: x.itemState, notDone: x.notDone, hasPlan: x.hasPlan, isBound, surfaces: surfaces.value, fee: (tid, sf, tooth) => itemFee(db.value, tid, sf, tooth), notes: { ...rootNotes.value, ...fillNote.value, ...x.planNotes }, loose: loosePairs.value, negDone: negated.value.pairs, later: itemParse.value.suggested.filter(p => (x.dictTypes || []).includes(p.typeId)) }), itemParse.value.done, db.value.types)
  })
  /** v2.19b (gyűjtő v2.19 3. pont 7.): az előnézetben áthúzott, „nem történt” jelzésű tagadott műveletek és anyagok (a mentett tételek közé nem kerülnek) */
  const negatedView = computed<{ key: string; label: string; kind: 'tetel' | 'anyag' }[]>(() => {
    const done = new Set(items.value.filter(i => i.state === 'done').map(i => `${i.tooth ?? 0}:${i.typeId}`))
    const tl = (id: string) => (db.value.types.find(t => t.id === id)?.name || id).split(',')[0]!
    return [
      ...negated.value.pairs.filter(p => !done.has(`${p.tooth ?? 0}:${p.typeId}`)).map(p => ({ key: `t:${p.tooth ?? 0}:${p.typeId}`, label: `${p.tooth ? p.tooth + ' – ' : ''}${tl(p.typeId)}`, kind: 'tetel' as const })),
      ...negated.value.items.map(id => { const it = db.value.items.find(i => i.id === id); return { key: 'a:' + id, label: it ? it.name.split(' (')[0]! : id, kind: 'anyag' as const } }),
    ]
  })
  /** v2.19b (gyűjtő v2.19 7. pont 2.): a gyökérkezelés kimondott lépései a fog gyökérkezelési tételeinek részleteként */
  const canals = computed<Record<number, string[]>>(() => { const t = s.value?.text || ''; return /gy[oö]k|csatorn/i.test(t) ? Object.fromEntries(Object.entries(detailFacts(t, teethOfS).byTooth).filter(([, v]) => v.csatornak?.length).map(([n, v]) => [n, v.csatornak!])) : {} })
  const rootNotes = computed<Record<string, string>>(() => {
    const out: Record<string, string> = {}
    const steps = rootStepLines(parseText.value, db.value, itemParse.value.tempFree)
    // v2.25 (B-144): a felsorolt gyökerek / csatornák a gyökérkezelés részleteként, nem felszínként
    itemParse.value.done.forEach(p => { const c = p.tooth ? canals.value[p.tooth] : undefined; if (c?.length && p.typeId === 'gyoker') out[`${p.tooth}:${p.typeId}`] = `csatornák: ${c.join(', ')}` })
    if (!steps.length) return out
    itemParse.value.done.forEach(p => { const st = steps.find(r => r.tooth === p.tooth); const g = db.value.types.find(t => t.id === p.typeId); if (st && (p.typeId === 'gyoker' || g?.group === 'GY')) out[`${p.tooth ?? 0}:${p.typeId}`] = [out[`${p.tooth ?? 0}:${p.typeId}`], `lépések: ${st.steps.join(', ')}`].filter(Boolean).join(' · ') })
    return out
  })
  /** v2.22 (B-116): a kompozittól eltérő, kimondott tömőanyag a tömés sorában („anyag: amalgám”) */
  const fillNote = computed<Record<string, string>>(() => Object.fromEntries(fillNotes(parseText.value, db.value).map(f => [`${f.tooth ?? 0}:tomes`, `anyag: ${f.name}`])))
  /** v2.15 3. pont (B-078): a fog nélküli tervezett tételek kitöltése; több jelöltnél kérdés (egy koppintás) */
  const planFill = computed(() => {
    const x = s.value; if (!x) return { plan: [] as PlannedItem[], asks: [] as PlanAsk[], filled: {} as Record<string, number> }
    const manual = Object.entries(x.assign).flatMap(([n, ts]) => ts.map(t => ({ tooth: Number(n), typeId: t })))
    return fillPlan(x.planItems, [...itemParse.value.done, ...manual], { rmPairs: x.rmPairs, ans: x.planFill, isBound })
  })
  const planAsks = computed(() => planFill.value.asks.map(a => ({ ...a, text: planAskText(a, (db.value.types.find(t => t.id === a.typeId)?.name.split(',')[0] || a.typeId).replace(/\s*\([^)]*\)/g, '').trim().toLowerCase()) })))
  /** a kérdés válasza: a tervezett tétel foga (0 = egyik sem – a diktált tételek „kezelés közben hozzáadva” maradnak) */
  function answerPlanAsk(key: string, tooth: number) {
    const x = s.value; if (!x) return
    x.planFill = { ...(x.planFill || {}), [key]: tooth }
    saveDraft()
  }
  /** B-050: az érvénytelen fogszámú mondat fog nélküli tételei (a fogválasztó kérdésig / elfogadásig jelölve) */
  const loosePairs = computed(() => itemParse.value.done.filter(p => p.tooth === null && p.invalid !== undefined && isBound(p.typeId)))
  /** B-050: a még el nem fogadott (fog nélküli, jelölt) tételek kulcsai – az anyagcsomagjuk elfogadás előtt nem vonódik le */
  const heldLoose = computed(() => new Set(loosePairs.value.filter(p => !s.value?.lifeOk?.[`life:fog:${p.invalid}`]).map(p => pairKey(null, p.typeId))))
  /** B-050: fogválasztás az érvénytelen fogszámú tételhez (a jelzés ezzel elfogadott) */
  function answerLoose(n: number, tooth: number) {
    const x = s.value; if (!x || !validTooth(tooth)) return
    x.looseTooth = { ...(x.looseTooth || {}), [n]: tooth }
    x.lifeOk = { ...(x.lifeOk || {}), [`life:fog:${n}`]: 'fix' }
    applyParse(); saveDraft()
  }
  /** az elvégzettként felismert tételek; v2.25 5. pont 1a.: a megválaszolatlan kérdésű (tisztázandó) tétel díja és készlete nem számít (doneItems) */
  const doneAll = computed(() => items.value.filter(i => i.state === 'done'))
  const heldKeys = computed(() => new Set(pairAsks.value.flatMap(q => q.hold?.pairs || [])))
  const doneItems = computed(() => doneAll.value.filter(i => !heldKeys.value.has(i.key)))
  const itemTotal = computed(() => doneItems.value.reduce((a, i) => a + i.fee, 0))
  /** v2.7d (5. alpont): a tervezett tétel egy koppintással „Elvégezve” (megerősítés), elhalasztható, vagy visszaállítható tervezettre */
  function setItemState(key: string, st: 'done' | 'postponed' | 'planned') {
    const x = s.value; if (!x) return
    delete x.notDone[key]
    if (st === 'planned') delete x.itemState[key]
    else x.itemState[key] = st
  }
  /** megerősítésre váró tervezett tételek (mentéskori összesítő kérdés, 6. alpont) */
  const pendingPlan = computed(() => unconfirmed(items.value))
  /* ---------- v2.12c 7. pont: tétel törlése (minden tételen, a tervezetten is) – visszavonható, megerősítő ablak nélkül ---------- */
  const lastRemoved = ref<{ key: string; label: string; snap: string; log?: string } | null>(null)
  const SNAP_KEYS = ['planItems', 'planned', 'rmPairs', 'assign', 'itemState', 'notDone', 'manualAdded', 'rmWarn', 'confirmedRows', 'extra', 'teeth', 'types', 'rmTeeth', 'rmTypes', 'dictTeeth', 'dictTypes', 'planNotes'] as const
  /** a tétel törlése: a tervezett tétel a tervből is törlődik (téves tervezés); a diktált tétel törlése az öntanulás naplójába kerül;
   * a tétel csomagja kikerül a levonandó anyagok közül, a diktált / kézzel átírt mennyiség nem változik, de a sor ⚠ jelet kap; a díj azonnal frissül */
  function removeItem(key: string) {
    const x = s.value; if (!x) return false
    const gone = items.value.find(i => i.key === key); if (!gone) return false
    const snap = JSON.stringify(Object.fromEntries(SNAP_KEYS.map(k => [k, x[k]])))
    const tn = db.value.types.find(t => t.id === gone.typeId)?.name || gone.typeId
    // v2.11 6. pont: a diktált tétel törlése az öntanulás naplójába (a tervezett / kézzel felvett nem diktált)
    const dictatedPair = itemParse.value.done.some(p => p.typeId === gone.typeId && (p.tooth === gone.tooth || p.tooth === null))
    let log: string | undefined
    if (gone.origin !== 'planned' && dictatedPair && x.text.trim() && !x.recordId) log = dictStore().addLog({ source: 'auto', kind: 'tetel', raw: x.dict.live || x.text, interpreted: key, final: `törölt tétel: ${gone.tooth ?? '–'} ${tn}`, live: x.dict.live || undefined, recognizer: x.dict.recognizer })?.id
    // anyagok: a diktált / kézzel átírt mennyiségű sor megmarad, ⚠ jellel (újra meg kell erősíteni)
    const warn = rmWarnIds(db.value.types, gone.typeId, rows.value, x.overrides)
    if (warn.length) {
      x.rmWarn = [...new Set([...(x.rmWarn || []), ...warn])]
      x.confirmedRows = x.confirmedRows.filter(id => !warn.includes(id))
      warn.forEach(id => { if (x.overrides[id] !== undefined && !x.extra.includes(id)) x.extra.push(id) })
    }
    if (gone.origin === 'planned') {
      x.planItems = x.planItems.filter(p => pairKey(p.tooth, p.typeId) !== key)
      delete x.itemState[key]; delete x.notDone[key]
      if (gone.tooth && x.planned && !x.planItems.some(p => p.tooth === gone.tooth)) { x.planned = { teeth: x.planned.teeth.filter(n => n !== gone.tooth), surfaces: Object.fromEntries(Object.entries(x.planned.surfaces).filter(([n]) => Number(n) !== gone.tooth)) } }
    }
    if (!x.rmPairs.includes(key)) x.rmPairs.push(key)
    if (gone.tooth && x.assign[gone.tooth]) x.assign[gone.tooth] = x.assign[gone.tooth]!.filter(t => t !== gone.typeId)
    x.manualAdded = (x.manualAdded || []).filter(k => k !== key)
    lastRemoved.value = { key, label: `${gone.tooth ? gone.tooth + ' ' : ''}${tn.split(',')[0]}`, snap, log }
    return true
  }
  /** „Visszavonás”: a törlés előtti állapot (a naplóbejegyzés is kikerül) */
  function undoRemove() {
    const x = s.value, u = lastRemoved.value; if (!x || !u) return false
    Object.assign(x, JSON.parse(u.snap))
    if (u.log) { const d = dictStore(); d.s.log = d.s.log.filter(e => e.id !== u.log); d.s.queue = d.s.queue.filter(e => e.id !== u.log) }
    lastRemoved.value = null
    return true
  }
  /** kezelés közben hozzáadott tétel (a kartonba „hozzáadva” jelöléssel kerül) – belső (diktálásból / ⚠ választásból) */
  function addItemRaw(tooth: number | null, typeId: string) {
    const x = s.value; if (!x) return
    // B-054: a kézzel hozzáadott tétel foga és típusa kézi – a diktálás szövegétől függetlenül megmarad
    if (tooth) x.dictTeeth = (x.dictTeeth || []).filter(t => t !== tooth)
    x.dictTypes = (x.dictTypes || []).filter(t => t !== typeId)
    if (tooth && !x.teeth.includes(tooth)) { x.teeth.push(tooth); x.rmTeeth = x.rmTeeth.filter(t => t !== tooth) }
    if (!x.types.includes(typeId)) { x.types.push(typeId); x.rmTypes = x.rmTypes.filter(t => t !== typeId) }
    x.rmPairs = x.rmPairs.filter(k => k !== pairKey(tooth, typeId))
    if (tooth) { x.assign[tooth] = [...new Set([...(x.assign[tooth] || []), typeId])]; x.focusTooth = tooth }
  }
  /** v2.12c 7. pont: kézi felvétel (a „+ Hozzáad” űrlapokról) – tudatos döntés: a művelet anyagcsomagja azonnal levonandó, diktált kezelésnél is
   * (a v2.6 6. pont kivétele); a tervezett tétellel azonos felvétel a tervezettet erősíti meg */
  function addItem(tooth: number | null, typeId: string) {
    const x = s.value; if (!x) return
    addItemRaw(tooth, typeId)
    const plan = x.planItems.find(p => matchesPlan(p, { tooth, typeId }))
    // v2.15 3. pont: a fog nélküli tervezett tétel a kézzel megadott foggal töltődik ki (a kitöltött tétel kulcsa a fogé)
    const key = plan && !(plan.tooth === null && tooth && isBound(typeId)) ? pairKey(plan.tooth, plan.typeId) : pairKey(tooth, typeId)
    if (plan) { x.itemState[key] = 'done'; delete x.notDone[key] }
    x.manualAdded = [...new Set([...(x.manualAdded || []), key])]
    // a csomag anyagai a korábbi törlés ⚠ jelét elveszítik (a csomag ismét szerepel)
    const mats = db.value.types.find(t => t.id === typeId)?.mats.map(m => m.item) || []
    x.rmWarn = (x.rmWarn || []).filter(id => !mats.includes(id))
  }

  /* ---------- v2.11 4. és 7. pont: kétértelműség – jelöltek, egy koppintásos visszakérdezés ---------- */
  const ambHits = ref<AmbHit[]>([])
  const ambPick = computed(() => pickQuestions(ambHits.value, s.value?.ambAns || {}, dictStore().s.ambChoices || {}))
  /** a kérdezett elemek (legfeljebb 2) */
  const ambQuestions = computed(() => ambPick.value.ask)
  /** a kérdés nélkül, a legvalószínűbb jelölttel bekerült (jelölt) elemek – a kérdezettek is ide tartoznak, amíg nincs válasz */
  const ambOpen = computed(() => [...ambPick.value.ask, ...ambPick.value.marked])
  const ambMarked = computed(() => ambPick.value.marked)
  /** a választás: érvényesül, és helyben megjegyződik (azonos kétértelműségnél legközelebb ugyanez, kérdés nélkül – a teljes öntanulás a v2.11b 6. pontja) */
  function answerAmb(key: string, choice: CandId) {
    const x = s.value, h = ambHits.value.find(v => v.key === key); if (!x || !h) return
    x.ambAns = { ...(x.ambAns || {}), [key]: choice }
    const d = dictStore(); d.s.ambChoices = { ...(d.s.ambChoices || {}), [h.sig]: choice }
    d.addLog({ source: 'auto', kind: 'ketertelmu-valasz', pattern: h.sig, outcome: choice, raw: x.dict.live || x.text, interpreted: pipe.value.text, final: `„${h.phrase}” → ${h.cands.find(c => c.id === choice)?.label || choice}`, recognizer: x.dict.recognizer })
    applyParse()
  }
  /* ---------- v2.11 5. pont: életszerűségi ellenőrzés (nem blokkol; a jelzett mennyiség levonása csak elfogadás után) ---------- */
  const lifeNotes = computed<LifeNote[]>(() => lifeOf(Object.fromEntries(rows.value.filter(r => r.checked && !r.planned).map(r => [r.id, r.qty]))))
  /** a tételre (fogra, műveletre) vonatkozó jelzések – az anyagsoroktól függetlenül */
  const lifePairs = computed<LifeNote[]>(() => lifeOf({}))
  const lifeOf = (qty: Record<string, number>): LifeNote[] => {
    const x = s.value; if (!x || x.recordId) return []
    const p = patient.value
    const chartTeeth = new Set(reviewC.value.filter(f => f.kind === 'chart').map(f => Number(f.data?.tooth)))
    return lifeCheck({
      text: pipe.value.text, items: db.value.items, types: db.value.types,
      done: doneAll.value.map(i => ({ tooth: i.tooth, typeId: i.typeId })), surfaces: surfaces.value,
      qty,
      status: patients.latestStatus(x.patientId)?.teeth || {}, age: p?.birth ? ageOn(p.birth, x.date) : null, ageLimit: db.value.settings.primaryAgeLimit ?? 14,
    }).filter(n => !(n.kind === 'hianyzo' && n.tooth && chartTeeth.has(n.tooth))) // a fogtérkép ⚠ (meglévő jelzés) már kérdez
      // B-050: az érvénytelen fogszámú mondat tétele fog nélkül, jelölve – fogválasztó kérdéssel
      .map(n => {
        if (n.kind !== 'fogszam') return n
        const ts = [...new Set(loosePairs.value.filter(p => p.invalid === n.tooth).map(p => db.value.types.find(t => t.id === p.typeId)?.name.split(',')[0] || p.typeId))]
        return ts.length ? { ...n, ask: 'tooth' as const, text: `${n.text} A tétel (${ts.join(', ')}) fog nélkül, jelölve – melyik fog? Elfogadásig anyag nem vonódik le.` } : n
      })
      // v2.19b (gyűjtő v2.19 6. pont 6., 8. pont 2.): a „tömés” szó nélkül (fogszám + felszín) vagy a befejezett alakból („kihúzva”) következtetett tétel – egy kattintásos megerősítés
      .concat(inferred.value.filter(p => doneAll.value.some(i => i.tooth === p.tooth && i.typeId === p.typeId)).map(p => {
        const nm = db.value.types.find(t => t.id === p.typeId)?.name.split(',')[0] || p.typeId
        return { key: `life:megerosit:${p.tooth ?? 0}:${p.typeId}`, kind: 'megerosites' as const, tooth: p.tooth ?? undefined, item: undefined,
          text: p.why === 'felszin' ? `${p.tooth ? p.tooth + ': ' : ''}${nm} – a fogszám és a felszín alapján („tömés” szó nélkül). Valóban tömés történt?`
            : `${p.tooth ? p.tooth + ': ' : ''}${nm} – a befejezett alakból (pl. „kihúzva”) elvégzett tételként; a fogállapot is frissül. Valóban ma történt?` } as LifeNote
      }))
  }
  const lifeOpen = computed(() => lifeNotes.value.filter(n => !s.value?.lifeOk?.[n.key]))
  /** elfogadás („Rendben” = felülbírálás, helyben rögzítve a 6. ponthoz) vagy az egyértelmű javítás egy koppintással */
  function acceptLife(key: string, mode: 'ok' | 'fix') {
    const x = s.value, n = lifeNotes.value.find(v => v.key === key); if (!x || !n) return
    x.lifeOk = { ...(x.lifeOk || {}), [key]: mode }
    if (mode === 'fix' && n.fix?.qty !== undefined && n.item) { x.overrides[n.item] = n.fix.qty; confirmRow(n.item) }
    const d = dictStore()
    if (mode === 'ok' && n.kind !== 'megerosites') d.s.lifeOverrides = noteOverride(d.s.lifeOverrides || [], n, n.item ? rows.value.find(r => r.id === n.item)?.qty : undefined)
  }
  /** v2.11 2. pont (c): a következő teendő időpont-javaslata (az első szabad időpont a határnaptól) – foglalás csak kattintásra, a Teendők között */
  function sugSlot(g: SugDraft): { date: string; time: string } | null {
    const x = s.value; if (!x) return null
    const t = db.value.types.find(v => v.id === g.typeId)
    // v2.21 (B-112): kimondott idő nélkül a következő teendő legkorábban másnap, korona / híd átadása, rögzítése 7 nap múlva
    const due = g.due || (isNextStep(g) ? nextStepFrom(t, parseText.value, x.date > today() ? x.date : today()) : null)
    return nextStepSlot(from => freeSlots(db.value, x.doctorId, t?.dur || 30, t?.buffer || 0, 1, null, from), due, today())
  }
  const isNextStep = (g: SugDraft) => itemParse.value.suggested.some(p => p.next && pairKey(p.tooth, p.typeId) === g.key)

  /* ---------- javasolt további kezelések (12. pont) ---------- */
  const suggestList = computed<SugDraft[]>(() => {
    const x = s.value; if (!x) return []
    const list: SugDraft[] = itemParse.value.suggested.filter(p => !x.rmSug.includes(pairKey(p.tooth, p.typeId))).map(p => ({
      key: pairKey(p.tooth, p.typeId), tooth: p.tooth, typeId: p.typeId, surfaces: p.tooth ? [...(surfaces.value[p.tooth] || x.manualSurf[p.tooth] || [])] : [],
      urgency: p.urgent ? 'urgent' : 'recommended', due: p.dueDays !== null ? addDays(x.date, p.dueDays) : null, note: p.bridgeFix ? 'híd rögzítése' : '' }))
    x.sugExtra.forEach(e => { if (!list.some(l => l.key === e.key)) list.push(e) })
    return list.map(l => ({ ...l, ...(x.sugMeta[l.key] || {}) }))
  })
  function addSuggestion(tooth: number | null, typeId: string) {
    const x = s.value; if (!x) return
    const key = pairKey(tooth, typeId); x.rmSug = x.rmSug.filter(k => k !== key)
    if (!x.sugExtra.some(e => e.key === key)) x.sugExtra.push({ key, tooth, typeId, surfaces: [], urgency: 'recommended', due: null, note: '' })
  }
  function removeSuggestion(key: string) { const x = s.value; if (!x) return; x.sugExtra = x.sugExtra.filter(e => e.key !== key); if (!x.rmSug.includes(key)) x.rmSug.push(key) }
  function setSuggestion(key: string, patch: Partial<SugDraft>) { const x = s.value; if (!x) return; x.sugMeta[key] = { ...(x.sugMeta[key] || {}), ...patch } }

  /* ---------- diktált fogállapot-változás (4. pont) ---------- */
  /** v2.12c 11. pont 3.: a kezelés közben elhangzó „a többi ép” állapota (a többi fogra – vázlatként, a záró összesítőben jóváhagyva) */
  const dictRest = ref<string[] | null>(null)
  const routeCtx = () => ({ types: db.value.types, items: db.value.items, statusDict: db.value.settings.statusDict })
  type StatusChange = { tooth: number; from: string[]; to: string[]; manual: boolean; rest?: boolean; warn?: boolean }
  const statusChanges = computed<StatusChange[]>(() => {
    const x = s.value; if (!x) return []
    const prev = patients.latestStatus(x.patientId)?.teeth || {}
    const merged: Record<string, string[]> = {}
    Object.entries(dictStatus.value).forEach(([n, st]) => { if (!x.statusOff.includes(n)) merged[n] = st })
    Object.entries(x.statusManual).forEach(([n, st]) => { merged[n] = st })
    const out: StatusChange[] = Object.entries(merged).map(([n, to]) => ({ tooth: Number(n), from: prev[n] || [], to, manual: n in x.statusManual }))
    // „a többi”: minden más fog (a kimondott, a kézzel megadott és a ma kezelt fogak kivételével); ellentmondó korábbi státusznál ⚠
    if (dictRest.value?.length && !x.statusOff.includes('rest')) {
      const ex = [...Object.keys(dictStatus.value).map(Number), ...Object.keys(x.statusManual).map(Number), ...x.teeth, ...items.value.map(i => i.tooth).filter((n): n is number => !!n)]
      restTeeth(allTeeth(dentition.value), ex, dictRest.value, prev).filter(r => !x.statusOff.includes(String(r.tooth))).forEach(r => out.push({ ...r, manual: false, rest: true }))
    }
    // v2.18 (B-088): a kimondott / kézzel megadott fogállapot akkor is rögzül (Lelet / státusz, fogtérkép, karton), ha megegyezik a korábbi státusszal –
    // a státuszfelvétel a mai állapotot rögzíti; korábban a változatlan fogak kiestek, így az ismételt diktálásnál (ugyanannál a páciensnél) nem maradt Lelet sor.
    // A „többi fog” sorból továbbra is csak a ténylegesen változó fogak kerülnek be.
    return out.filter(c => !c.rest || [...c.from].sort().join() !== [...c.to].sort().join()).sort((a, b) => a.tooth - b.tooth)
  })
  /** 11. pont: a fogtérképen jelölt vázlat (a diktálásból felismert fogállapotok) */
  const statusSketch = computed(() => { const m: Record<string, string[]> = {}; statusChanges.value.forEach(c => { m[c.tooth] = c.to }); return Object.keys(m).length ? m : null })
  /** a „többi” vázlat elvetése egyben */
  function dropRest() { const x = s.value; if (x && !x.statusOff.includes('rest')) x.statusOff.push('rest') }
  function setStatusChange(n: number, to: string[] | null) { const x = s.value; if (!x) return; if (to === null) { delete x.statusManual[n]; if (!x.statusOff.includes(String(n))) x.statusOff.push(String(n)) } else { x.statusManual[n] = to; x.statusOff = x.statusOff.filter(k => k !== String(n)) } }
  /** „bal alsó 48-as”: az oldal és a fogszám ellentmond – a mentés előtt meg kell erősíteni */
  const sideConflicts = computed(() => itemParse.value.conflicts.filter(c => !s.value?.confirmedConf.includes(c.key)))
  function confirmConflict(key: string) { const x = s.value; if (x && !x.confirmedConf.includes(key)) x.confirmedConf.push(key) }

  /* ---------- anyagjavaslat ---------- */
  const rows = computed<MatRow[]>(() => {
    const x = s.value; if (!x) return []
    // v2.7d: a várható anyagok a még tervezett tételek csomagjából is (tervezett jelöléssel), a levonás csak az elvégzettekből
    // B-050: az érvénytelen fogszámú, még el nem fogadott tétel csomagja nem kerül a levonandó anyagok közé
    const pm = planMaterials(db.value, items.value.filter(i => !(i.tooth === null && heldLoose.value.has(i.key)) && !heldKeys.value.has(i.key)))
    // v2.12c 7. pont: a kézzel felvett tétel csomagja azonnal levonandó (diktált kezelésnél sem javaslat)
    const fromManual = pkgForItems(db.value, items.value.filter(i => i.state === 'done' && (x.manualAdded || []).includes(i.key)))
    // v2.11 2. pont (d): a diktált anyagváltozat a csomag alapanyagát felülírja („üvegionomer tömés” → kompozit helyett üvegionomer)
    const said = [...(parsed.value.typeMat || []), ...Object.keys(parsed.value.qty)]
    const pkg = applyVariants(pm.all, said, db.value.items).pkg
    const mm = macroMats.value
    // v2.19b (gyűjtő v2.19 3. pont 2., 4.): a tagadott anyag („Nem kellett érzésteleníteni.”) a csomagból sem vonódik le (érzéstelenítésnél a tű sem);
    // kézzel hozzáadva / átírva megmarad
    const negI = new Set(negItemsExpand(negated.value.items, db.value.items))
    negI.forEach(id => { if (!x.extra.includes(id) && x.overrides[id] === undefined) delete pkg[id] })
    const ids = new Set([...Object.keys(pkg), ...Object.keys(mm), ...Object.keys(parsed.value.qty), ...Object.keys(parsed.value.rel || {}), ...x.extra])
    const order = db.value.items.map(i => i.id)
    return [...ids].filter(id => db.value.items.some(i => i.id === id)).sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((id): MatRow | null => {
      // a diktált szám a teljes mennyiség; „még / plusz N” esetén a csomag + N
      const mq = mm[id]?.qty || 0
      const pk = (pkg[id] || 0) + mq, abs = parsed.value.qty[id], dRel = parsed.value.rel?.[id]
      const dq = abs !== undefined ? abs : dRel !== undefined ? pk + dRel : undefined
      let st: RowState
      // v2.4 15. pont: a rövidítés sora nem ⚠ (a diktált szám az összes mennyiség, a „plusz N” hozzáadódik)
      if (mq > 0) st = 'macro'
      else if (dq === undefined && pk > 0) st = 'pkg'
      else if (dq !== undefined && pk === 0) st = 'dict'
      else if (dq !== undefined && dq === pk) st = 'ok'
      else if (dq !== undefined) st = 'diff'
      else st = 'manual'
      const auto = dq !== undefined ? dq : pk > 0 ? pk : 1
      const qty = x.overrides[id] !== undefined ? x.overrides[id]! : auto
      // v2.6 6. pont: diktált kezelésnél a csomagból el nem hangzott anyag csak javaslat – „Hozzáadom” nélkül nem von le
      const planned = st === 'pkg' && pm.plannedOnly.includes(id) && !x.extra.includes(id)
      // v2.7d: az előtöltött (tervezett tételből jövő) anyag nem javaslat – a megerősített tétellel együtt elfogadott
      const sug = st === 'pkg' && !planned && !(pm.fromPlanDone[id] || 0) && !(fromManual[id] || 0) && dictated(x) && !(x.pkgOk || []).includes(id) && x.overrides[id] === undefined && !said.includes(id)
      if (sug && pkgMutedFor(id)) return null
      const rmWarn = (x.rmWarn || []).includes(id) && !x.confirmedRows.includes(id)
      return { id, pk, dq, dRel, st, auto, qty, manual: x.overrides[id] !== undefined && x.overrides[id] !== auto, checked: sug ? false : !x.unchecked.includes(id), macro: mm[id]?.macro, sug, planned, ...(rmWarn ? { rmWarn } : {}) }
    }).filter((r): r is MatRow => !!r)
  })
  /** v2.6 6. pont: diktált (és nem utólag szerkesztett) kezelés */
  const dictated = (x: Session) => !x.recordId && !!x.text.trim()
  /** a kezelés + anyag kulcs a tanuláshoz („nálam ez az anyag ne kerüljön javaslatra ennél a kezelésnél”) */
  const pkgKey = (id: string) => `${[...new Set(doneItems.value.filter(i => db.value.types.find(t => t.id === i.typeId)?.mats.some(m => m.item === id)).map(i => i.typeId))].sort().join('+')}|${id}`
  const pkgMutedFor = (id: string) => dictStore().s.pkgMuted.includes(pkgKey(id))
  const pkgSug = computed(() => rows.value.filter(r => r.sug))
  function addPkg(id: string) { const x = s.value; if (!x) return; x.pkgOk = [...new Set([...(x.pkgOk || []), id])]; x.unchecked = x.unchecked.filter(v => v !== id) }
  function addAllPkg() { pkgSug.value.forEach(r => addPkg(r.id)) }
  /** a felajánlott „Ne javasold többé” (5 alkalomból 5 elvetés után) */
  const pkgOfferMute = (id: string) => offerMute(dictStore().s.pkgStats[pkgKey(id)])
  function mutePkg(id: string) { const d = dictStore(); const k = pkgKey(id); if (!d.s.pkgMuted.includes(k)) d.s.pkgMuted.push(k) }
  function countPkg() {
    const d = dictStore()
    rows.value.forEach(r => {
      if (r.st !== 'pkg' || !s.value || !dictated(s.value)) return
      const k = pkgKey(r.id), st = d.s.pkgStats[k] || { yes: 0, no: 0 }
      if (r.sug) st.no++; else st.yes++
      d.s.pkgStats[k] = st
    })
  }
  /** v2.21 2. pont 4.: a hangzás alapján csak valószínűsített nevű anyagok (a kimondott szöveg egyik kulcsszavukat sem tartalmazza) */
  const soundMats = computed<Set<string>>(() => {
    const sw = pipe.value.sound || []; if (!sw.length) return new Set()
    const to = tokenize(sw.map(v => v.to).join('. ')), raw = tokenize(pipe.value.cleaned)
    const hit = (toks: string[], it: { kw?: string[] }) => toks.some((_, i) => anyKw(toks, i, it.kw))
    return new Set(db.value.items.filter(it => hit(to, it) && !hit(raw, it)).map(it => it.id))
  })
  /** v2.21 2. pont: a diktálásból felismert anyag megerősítés nélkül kerül be; ⚠ csak bizonytalanságnál (valószínűsített név, életszerűtlen mennyiség, törölt tétel anyaga) */
  const rowAsk = computed<Set<string>>(() => {
    const x = s.value; if (!x || x.recordId) return new Set()
    const life = new Set(lifeOpen.value.map(n => n.item).filter(Boolean))
    return new Set(rows.value.filter(r => r.checked && !x.confirmedRows.includes(r.id) && (r.rmWarn || ((r.st === 'diff' || r.st === 'dict') && (soundMats.value.has(r.id) || life.has(r.id))))).map(r => r.id))
  })
  const rowsReview = computed(() => rowAsk.value.size)
  /** v2.25: a válaszra váró kérdések és a törölt tétel után megmaradt, megerősítendő anyagsorok */
  const rowsWarn = computed(() => rows.value.filter(r => r.rmWarn && rowAsk.value.has(r.id)).length)
  const toReview = computed(() => (s.value?.recordId ? 0 : rowsWarn.value + askBlock.value.questions.length))

  /** v2.6 4. pont 3.: a kiszűrt (nem rendeléshez kapcsolódó) szakaszok nem kerülnek mentésre, piszkozatba sem */
  function keptText(x: Session): string {
    let t = x.text
    ;(pipe.value.raw === x.text ? pipe.value.contentRemoved : []).forEach(r => { t = t.replace(r, ' ') })
    // v2.12c 11. pont: a megválaszolatlan (lehet parodontális) mondat sem vész el – a diktált szövegben marad
    if (x.perioAsk?.length) t = (t.trim() ? t.trim().replace(/([^.!?])$/, '$1.') + ' ' : '') + x.perioAsk.join(' ')
    return t.replace(/[ \t]{2,}/g, ' ').trim()
  }
  /* ---------- v2.6 8. pont: kötött szerkezetű kezelési összefoglaló a jóváhagyott tételekből ---------- */
  // B-049: a szokásos mennyiség nem lehet kevesebb a csomag (fogonkénti szabállyal már a fogszámmal arányos) mennyiségénél
  const sumDevs = computed(() => {
    // v2.22 4. pont 2.: a kimondott varratok száma nem eltérés a sebvarrás csomagjától
    const sut = sutureItem(db.value.items), sutN = doneItems.value.filter(i => i.typeId === sutureType(db.value.types)).length
    const usual = (r: MatRow) => (r.id === sut ? Math.max(0, r.pk - sutN) : r.pk)
    const hist = db.value.records.filter(r => r.id !== s.value?.recordId).flatMap(r => r.materials.map(m => ({ item: m.item, qty: m.qty })))
    return deviations(rows.value.filter(r => r.checked && r.qty > 0).map(r => { const it = db.value.items.find(i => i.id === r.id); return { id: r.id, name: it?.name || r.id, unit: it?.unit || '', group: it?.group || '', qty: r.qty, usual: Math.max(usualQty(r.id, usual(r), hist), usual(r)) } }))
  })
  const statusName = (code: string) => db.value.settings.statusDict.find(d => d.id === code)?.name || code
  /* ---------- v2.10 3. pont: szabad szövegű közlések (amelyekből az értelmező nem nyert ki tényt, és nem panasz) ---------- */
  /** a mondatból nyert-e tényt az értelmező (fog, kezelés, anyag, állapot, javaslat) – ugyanazzal a lánccal, mint a kezelés feldolgozása */
  function sentenceHasFacts(sentence: string): boolean {
    const t = preprocess(sentence, { vocab: vocab.value, contentFilter: false }).text
    const st = { items: db.value.items, types: db.value.types }
    const r = analyze(t, st)
    if (r.teeth.length || r.types.length || Object.keys(r.qty).length || (r.typeMat || []).length) return true
    if (Object.keys(analyzeStatus(t, db.value.settings.statusDict, 'permanent', { explicitOnly: true }).teeth).length) return true
    // v2.19b: a tagadott tétel / anyag mondata nem szabad közlés (a megjegyzés-sor a tagadásból készül)
    const ng = negatedFacts(t, st); if (ng.pairs.length || ng.items.length) return true
    return analyzeItems(t, st).suggested.length > 0
  }
  // v2.11b 11. pont: a tájékoztatás és a diagnózis saját szakaszba kerül (nem szabad közlésként, nem kétszer)
  // v2.11c 13. pont 2.: azonos tartalmú szabad közlés (azonos kategória, lényegében azonos szöveg) egyszer; eltérő számnál a későbbi érvényes, jelölve
  // v2.16 (B-081): a nézetváltó mondat („Most a kezelés.”) nem szabad közlés (nem Megjegyzés-jelölt, nem kerül a páciens-változatba és az AI-hívásba)
  // B-083: a tételhez rendelt fogszín mondata („A2-es fogszín.”) nem kerül külön Megjegyzés sorba (nincs dupla)
  const freeAll = computed(() => freeStatements((pipe.value.contentKept || []).filter(k => !(pipe.value.commands || []).includes(k) && !extraKinds(k).some(x => x === 'info' || x === 'diag')), { hasFacts: sentenceHasFacts, complaints: pipe.value.complaints, advice: pipe.value.advice })
    .filter(f => !(isShadeOnly(f.text) && usedShades.value.has(sentenceDetails(f.text).fogszin!))))
  const freeStmts = computed(() => dedupeStmts(freeAll.value))
  /** v2.11b 11. pont 3.: szövődmény / rendkívüli esemény – Megjegyzés, jelölve (a tényt is tartalmazó mondat is) */
  const isEvent = (t: string) => EVENT_RE.test(norm(t))
  const freeLines = computed<FreeLine[]>(() => freeStmts.value.map(f => { const l = freeLine(f, s.value?.sumAi?.free?.[f.id]); return isEvent(f.text) ? { ...l, mark: 'event' as const } : f.corr ? { ...l, mark: 'corr' as const } : l }))
  /* ---------- v2.11b 11. pont: érzéstelenítés részletei, diagnózis, szövődmény, tájékoztatás ---------- */
  // v2.11c 13. pont: a pontosított fog és mennyiség a diagnózis / érzéstelenítés soraiban is érvényes
  const keptCorr = computed(() => corrections((pipe.value.contentKept || []).join(' '), sentFacts))
  const teethOfS = (sent: string) => { const sub = keptCorr.value.toothSub; return [...new Set(analyze(preprocess(sent, { vocab: vocab.value, contentFilter: false }).text, { items: db.value.items, types: db.value.types }).teeth.map(n => sub[n] ?? n))] }
  const keptTxt = computed(() => keptCorr.value.text)
  const diagHits = computed(() => diagnoses(keptTxt.value, teethOfS))
  /* ---------- v2.26a 6. pont 3c.: a kimondott BNO-diagnózis (a fogtérképre nem kerül); 8. pont: a „Jelentés” fül ---------- */
  const bnoSaid = computed(() => (s.value?.mode === 'status' ? [] : bnoHits(s.value?.text || "", teethOfS)))
  const finNow = computed<Fin>(() => s.value?.fin || siteFin(db.value))
  const reportIn = (): ReportIn => ({ items: doneItems.value.map(i => ({ key: i.key, tooth: i.tooth, typeId: i.typeId, surfaces: [...(i.tooth ? surfaces.value[i.tooth] || i.surfaces : i.surfaces)] })), types: db.value.types, said: bnoSaid.value,
    statusOf: (n: number) => statusChanges.value.filter(c => c.tooth === n).flatMap(c => c.to), picks: s.value?.repPick || {} })
  const reportLive = computed(() => reportRows(reportIn()))
  const reportSigNow = computed(() => reportSig(reportIn().items, bnoSaid.value))
  /** 3.: a lista nem diktálás közben, hanem a Lezárás megnyitásakor frissül; ha a tételek azóta változtak, jelzi, és a jóváhagyás előtt újra frissül. Az orvos választásai azonnal látszanak. */
  const report = computed(() => {
    const x = s.value; if (!x?.repSnap || x.recordId) return null
    const sn = x.repSnap, rows = reportRows({ ...reportIn(), items: sn.items, said: sn.said })
    return { rows, stale: sn.sig !== reportSigNow.value, at: sn.at, fin: finNow.value, ok: reportOk(rows, finNow.value) }
  })
  function refreshReport() { const x = s.value; if (!x || x.recordId) return; const i = reportIn(); x.repSnap = { sig: reportSigNow.value, at: new Date().toISOString(), items: i.items, said: [...i.said] } }
  function setFin(f: Fin) { if (s.value) s.value.fin = f }
  function pickReport(key: string, field: keyof RepPick, code: string) { const x = s.value; if (!x) return; const cur = { ...(x.repPick?.[key] || {}) }; if (code) cur[field] = code; else delete cur[field]; x.repPick = { ...(x.repPick || {}), [key]: cur } }
  const anesthLines = computed(() => anesthFacts(keptTxt.value, teethOfS))
  const infoLines = computed(() => infoFacts(keptTxt.value, consents.value.map(c => c.title)))
  const eventExtra = computed(() => {
    const have = new Set(freeAll.value.map(f => f.text.trim()))
    return eventSentences(keptTxt.value).filter(t => !have.has(t.trim())).map(t => ({ id: stmtId(t), section: 'Megjegyzés', text: t.trim(), mark: 'event' as const, src: t }))
  })
  /* ---------- v2.11b 9. pont: teljességi ellenőrzés – kezeléstípusonként elvárt adatok, egy soros „Hiányzik:” jelzés (nem blokkol) ---------- */
  /* ---------- B-083: a diktált fogszín a kezelés fogszínt igénylő tételéhez (fogszám nélkül a legutóbbihoz; több jelöltnél egy koppintásos kérdés) ---------- */
  const shadeWant = computed(() => doneItems.value.filter(i => i.tooth && wantsShade(i.typeId, db.value.types)).map(i => i.tooth!))
  const shadeP = computed(() => shadePlan(s.value?.text || '', teethOfS, shadeWant.value, s.value?.shadeAns || {}))
  const shadeAsks = computed(() => (s.value?.recordId ? [] : shadeP.value.asks))
  function answerShadeAsk(key: string, tooth: number) { const x = s.value; if (x) x.shadeAns = { ...(x.shadeAns || {}), [key]: tooth } }
  /** v2.22 (B-114): egy mondatban több fogszín – a fogak saját színe */
  const ownShades = (sent: string) => { const sub = keptCorr.value.toothSub; return Object.fromEntries(Object.entries(toothShades(preprocess(sent, { vocab: vocab.value, contentFilter: false }).text, db.value)).map(([n, v]) => [sub[Number(n)] ?? n, v])) as Record<number, string> }
  const reqDetails = computed(() => detailFacts(s.value?.text || '', teethOfS, shadeP.value.to, ownShades))
  /** a tételek fogszíne (tételkulcs → fogszín): a tétel adatainál, a kartonon, a PDF-en és a páciens-változatban */
  const itemShade = computed<Record<string, string>>(() => {
    const d = doneItems.value, sh = doneShades(d, reqDetails.value, [], db.value.types)
    return Object.fromEntries(d.map((i, k) => [i.key, sh[k]]).filter(([, v]) => v)) as Record<string, string>
  })
  /** v2.21 (B-111): a 📦 sorhoz a fog saját fogszíne – egy mondatban több színnél is („15 A2, 25 A3”) */
  const matShade = computed<Record<string, string>>(() => { const own = toothShades(parseText.value, db.value); return { ...itemShade.value, ...Object.fromEntries(items.value.filter(i => i.tooth && own[i.tooth]).map(i => [i.key, own[i.tooth!]!])) } })
  const usedShades = computed(() => new Set(Object.values(itemShade.value)))
  const reqMissing = computed<Missing[]>(() => {
    const x = s.value; if (!x) return []
    const d = dictStore()
    const mats = rows.value.filter(r => r.checked && r.qty > 0).map(r => ({ id: r.id, group: db.value.items.find(i => i.id === r.id)?.group || '' }))
    return missingData(doneItems.value.map(i => ({ tooth: i.tooth, typeId: i.typeId, surfaces: i.surfaces })), reqDetails.value, { types: db.value.types, mats, advice: pipe.value.advice, doneTypes: doneItems.value.map(i => i.typeId), muted: d.s.reqMuted, dismissed: x.reqOff || [] })
  })
  const reqLine = computed(() => missingLine(reqMissing.value))
  /** „nem releváns”: ebben a kezelésben nem kéri; 2 egyező elvetés után az adott kezeléstípusnál a program nem kéri (6. pont szerint) */
  function dismissReq(m: Missing) {
    const x = s.value; if (!x) return
    x.reqOff = [...new Set([...(x.reqOff || []), m.key])]
    const d = dictStore(), k = `${m.typeId}:${m.field}`
    if (noteDismiss(d.s.reqDismiss, m.typeId, m.field).muted && !d.s.reqMuted.includes(k)) d.s.reqMuted.push(k)
  }
  /** pótlás: a kiegészítő mondat a diktálás végére kerül („Fog 36, fogszín A2.”), és újra feldolgozódik */
  function fillReq(m: Missing, value: string) {
    const x = s.value; if (!x || !value.trim()) return
    const add = (fillPrefix(m) + value.trim()).replace(/[.\s]+$/, '') + '.'
    setText((x.text.trim() ? x.text.trim().replace(/([^.!?])$/, '$1.') + ' ' : '') + add, 0)
  }
  /** v2.12b 2. pont: a folyamatban lévő parodontális felvétel összefoglaló-sora (ugyanannál a páciensnél) */
  /** v2.12c 11. pont: „a többi ép” egy sorban (nem fogonként) */
  const restLine = (): string[] => { const r = statusChanges.value.filter(c => c.rest); return r.length ? [`A többi fog (${r.length}): ${r[0]!.to.map(statusName).join(', ')}${r.some(c => c.warn) ? ` – ellentmond a korábbi státusznak: ${r.filter(c => c.warn).map(c => c.tooth).join(', ')}` : ''}.`] : [] }
  /** v2.12c 11. pont 4.: a parodontális felvétel mért fogai (a záró összesítő sorához) */
  const perioCount = () => { const pe = usePerioStore(); return pe.patientId === s.value?.patientId && pe.hasData ? { teeth: Object.values(pe.state.teeth).filter(t => t.pd.some(v => v !== null)).length } : undefined }
  /* ---------- v2.14 8. pont: a vizit fajtája – a tervezett kezelésből és a ténylegesen rögzített tartalomból ---------- */
  const kindOfType = (id: string) => typeVisitKind(db.value.types.find(t => t.id === id))
  /** v2.18 (B-089): a Státuszfelvétel tétel típusa (a „statuszfelvetel”, különben az első státusz-fajtájú típus) */
  const statusTypeId = () => (db.value.types.some(t => t.id === 'statuszfelvetel') ? 'statuszfelvetel' : db.value.types.find(t => kindOfType(t.id) === 'status')?.id)
  /** a tervezett fajták (az időpont / a terv tételeiből, a tervezett sorrendben) */
  const planKinds = computed<VisitKind[]>(() => [...new Set((s.value?.planItems || []).map(p => kindOfType(p.typeId)))])
  /** a ténylegesen rögzített tartalom: státusz (diktált / kézi fogállapot), parodontális mérés, kezelés (elvégzett, nem státusz-típusú tétel) */
  const recordedKinds = computed<VisitKind[]>(() => {
    const x = s.value; if (!x) return []
    const pc = perioCount()
    return visitKinds({
      status: statusChanges.value.length > 0 || (x.mode === 'status' && Object.keys(statusDraft.value).length > 0) || doneItems.value.some(i => kindOfType(i.typeId) === 'status'),
      perio: !!pc && pc.teeth > 0 || doneItems.value.some(i => kindOfType(i.typeId) === 'perio'),
      treat: doneItems.value.some(i => kindOfType(i.typeId) === 'treat'),
    })
  })
  /** a vizit fajtája: a záró összesítőben javított, vagy a rögzített tartalomból adódó */
  const visitNow = computed<VisitKind[]>(() => (s.value?.visitKinds?.length ? s.value.visitKinds : recordedKinds.value))
  /** eltérés a tervezettől (pl. státuszfelvételre jött, de kezelés is történt) – az összesítő jelzi */
  const visitDiff = computed(() => visitMismatch(planKinds.value, visitNow.value))
  function setVisitKinds(k: VisitKind[] | undefined) { const x = s.value; if (x) x.visitKinds = k?.length ? [...k] : undefined }
  /** a tervezett státuszfelvétel / paro-státusz tétel a rögzített tartalommal egyezve elvégzett; eltérésnél tervezett marad (megerősítésig) */
  function autoConfirmVisit() {
    const x = s.value; if (!x || x.recordId) return 0
    const rec = new Set(recordedKinds.value)
    let n = 0
    items.value.filter(i => i.origin === 'planned' && i.state === 'planned').forEach(i => {
      const k = kindOfType(i.typeId)
      // v2.16 (B-082): a státuszfelvétel csak kimondott „Státuszfelvétel”-lel elvégzett (az a diktálásból már az); a diktált fogállapot magában nem – megerősítésre vár
      if (k === 'status') return
      if (k !== 'treat' && rec.has(k)) { x.itemState[pairKey(i.tooth, i.typeId)] = 'done'; delete x.notDone[pairKey(i.tooth, i.typeId)]; n++ }
    })
    return n
  }
  /* ---------- v2.12c 11. pont: egy diktálás, három fajta tartalom – mondatonként kezelés / státusz / parodontális mérés, kattintás nélkül ---------- */
  const lastRoute = ref<RouteResult | null>(null)
  /** a diktálás végén: a most elhangzott rész (tail) szétosztása; fromPerio: a felvétel a parodontális módban indult.
   * A parodontális rész a parodontális felvételbe, a kezelési rész a diktált szövegbe, a kétértelmű mondat kérdésként (egy koppintás). */
  function routeTail(tail: string, fromPerio: boolean): RouteResult | null {
    const x = s.value; if (!x || !tail.trim() || x.mode !== 'treat') return null
    const pe = usePerioStore()
    // v2.15 1. pont: a besorolás a diktálás előtti nézetből indul (státusz-nézetben a „46-os fog korona” fogállapot)
    const r = routeDictation(tail, routeCtx(), { perio: fromPerio, perioOn: perioOn(db.value), status: x.view === 'status' })
    // csak kezelési (és státusz) tartalom: a szöveg változatlan marad
    if (!fromPerio && r.segs.every(g => g.to === 'treat')) { lastRoute.value = r; x.view = viewAfter(r.segs, false, x.view || 'treat'); return r }
    const t = tail.trim()
    const cut = (cur: string) => { const pos = cur.lastIndexOf(t); return pos >= 0 ? (cur.slice(0, pos) + cur.slice(pos + t.length)).replace(/\s+$/, '') : cur }
    const join = (a: string, b: string) => (a.trim() ? a.trim().replace(/([^.!?])$/, '$1.') + ' ' : '') + b
    if (fromPerio) pe.setText(cut(pe.text)); else x.text = cut(x.text)
    if (r.perio) { if (pe.patientId !== x.patientId || !pe.active) pe.start(x.patientId); pe.append(r.perio) }
    if (r.treat) x.text = join(x.text, r.treat)
    if (r.ask.length) x.perioAsk = [...(x.perioAsk || []), ...r.ask]
    if (r.endPerio) { if (!pe.active || pe.patientId !== x.patientId) pe.start(x.patientId) } else if (pe.active && pe.patientId === x.patientId) pe.hide()
    lastRoute.value = r
    // v2.14 8. pont: a nézet a diktálás szerint magától vált (jelvény: „🦷 Státusz”, „Paro ▸ …”, „Kezelés”)
    x.view = viewAfter(r.segs, r.endPerio, x.view || 'treat')
    setText(x.text, 0)
    return r
  }
  /** a kétértelmű mondat: „Paro” → a parodontális felvételbe (a mód megnyílik), „Kezelés” → a diktált szövegbe */
  function answerPerioAsk(i: number, perio: boolean) {
    const x = s.value; const q = x?.perioAsk?.[i]; if (!x || q === undefined) return
    x.perioAsk = x.perioAsk!.filter((_, k) => k !== i)
    const pe = usePerioStore()
    if (perio) { if (pe.patientId !== x.patientId || !pe.active) pe.start(x.patientId); pe.append(q) }
    else setText((x.text.trim() ? x.text.trim().replace(/([^.!?])$/, '$1.') + ' ' : '') + q, 0)
    dictStore().addLog({ source: 'auto', kind: 'paro-kerdes', pattern: 'paro?', outcome: perio ? 'paro' : 'kezeles', raw: q, interpreted: '', final: `„${q}” → ${perio ? 'parodontális mérés' : 'kezelési diktálás'}`, recognizer: x.dict.recognizer })
  }
  const perioFindings = (): string[] => { const pe = usePerioStore(); return pe.patientId === s.value?.patientId && pe.line ? [pe.line] : [] }
  const summaryLines = computed<SummaryLine[]>(() => {
    const x = s.value; if (!x) return []
    const tn = (id: string) => db.value.types.find(t => t.id === id)?.name.split(',')[0] || id
    // az ismétlés-szűréssel kiesett szabad közlés sem kerül vissza tanácsként
    const freeTexts = new Set(freeAll.value.map(f => f.text))
    const p = sumPrefsOf(db.value)
    // B-047: a fogszámos (diktált / pótolt) fogszín a kezelési soron, ha szabad közlésként nem szerepel
    const doneL = dropAnesthDone(doneItems.value, db.value.types, anesthLines.value.length)
    const shades = doneShades(doneL, reqDetails.value, [...freeStmts.value.map(f => f.text), ...freeLines.value.map(l => l.text)], db.value.types)
    const lines0 = summarySkeleton({
      complaints: dedupeTexts(pipe.value.complaints),
      // v2.11c 12. pont 1.: korábbi kezelés ugyanazon a fogon (Beállításokban kikapcsolható)
      // B-084: a Lelet / státusz csak az ebben a kezelésben rögzített fogállapotokat tartalmazza – a fog korábbi kezeléseinek előzménye nem kerül bele
      history: [],
      // v2.12b 2. pont 5.: a parodontális státusz rövid sora (a részletes adat a kartonon); az egymondatos lelet („36: tasakmélység 5 mm, vérzés”)
      findings: [...statusFindingLine(statusChanges.value.filter(c => !c.rest), statusName), ...restLine(), ...perioMentions(x.text).map(mentionLine), ...perioFindings()],
      done: doneL.map((i, k) => withShade(`${i.tooth ? toothLabel(i.tooth) + ' – ' : ''}${tn(i.typeId)}${i.surfaces.length ? ' (' + i.surfaces.join('') + ')' : ''}${fillNote.value[i.key] ? ', ' + fillNote.value[i.key] : ''}.`, shades[k])),
      mats: rows.value.filter(r => r.checked && r.qty > 0).map(r => { const it = db.value.items.find(i => i.id === r.id); return { name: it?.name || r.id, qty: r.qty, unit: it?.unit || '' } }),
      // a szabad közlésként kezelt tanács a jelölt sorba kerül (nem kétszer)
      advice: dedupeTexts(pipe.value.advice.filter(a => !freeTexts.has(a))),
      diagnoses: [...diagHits.value.map(diagLine), ...[...new Set(bnoSaid.value.map(bnoLine))]],
      anesth: anesthLines.value.map(a => a.text),
      info: infoLines.value.map(i => i.text),
      // v2.11c 10. pont 3.: a következő teendő (dátummal / időtávval) a Terv szakaszban; az elfogadott időpont is
      next: [...suggestList.value.map(g => `${isNextStep(g) ? 'Következő teendő' : 'Javasolt'}: ${g.tooth ? toothLabel(g.tooth) + ' – ' : ''}${tn(g.typeId)}${g.due ? ' (' + fmtDate(g.due) + '-ig)' : ''}${g.book ? `, időpont: ${fmtDate(g.book.date)} ${g.book.time}` : ''}.`), ...Object.entries(x.notDone).map(([k, n]) => { const [t, id] = k.split(':'); return `Nem történt meg: ${Number(t) ? toothLabel(t) + ' – ' : ''}${tn(id!)}${n ? ' – ' + n : ''}.` })],
    }, sumDevs.value, [...freeLines.value, ...eventExtra.value])
    // v2.19b (gyűjtő v2.19 3. pont 9., 4. pont 3., 7. pont 2.): a tagadott (csomag szerint várt) lépés, a régi tömés eltávolítása, a gyökérkezelés lépései
    const lines = insertLines(lines0, v219bLines(parseText.value, db.value, db.value, doneItems.value.map(i => ({ tooth: i.tooth, typeId: i.typeId })), itemParse.value.tempFree))
    // v2.11c 13. pont 3.: a pontosítás által módosult sor jelölve (✦) marad átnézésre
    const cl = corrs.value.length ? [...corrs.value, ...keptCorr.value.list] : keptCorr.value.list
    const unitOf = (id: string) => db.value.items.find(i => i.id === id)?.unit || ''
    if (cl.length) lines.forEach(l => { if (!l.ai && ['Elvégzett kezelés', 'Diagnózis', 'Lelet / státusz'].includes(l.section) && !l.id.startsWith('hist:') && correctedLine(l.text, cl, unitOf)) { l.ai = true; l.mark = 'corr' } })
    return lines.filter(l => !(x.sumDel || []).includes(l.id)).map(l => {
      const edited = x.sumEdit?.[l.id] !== undefined
      const marked = l.ai && !(x.sumOk || []).includes(l.id) && !edited
      return { ...l, text: x.sumEdit?.[l.id] ?? (l.id.startsWith('dev:') ? x.sumAi?.lines[l.id] || l.text : l.text), ai: marked, mark: marked ? l.mark : undefined }
    })
  })
  /* ---------- v2.11c 12. pont 2.: gyógyszer – egészségügyi figyelmeztetés ütközés (csak jelez; a mentést nem blokkolja; a laikus változatba nem kerül) ---------- */
  const conflicts = computed<ConflictHit[]>(() => {
    const x = s.value, p = patient.value; if (!x || !p?.healthWarning) return []
    const mats = rows.value.filter(r => r.checked && r.qty > 0).map(r => db.value.items.find(i => i.id === r.id)?.name || '')
    return conflictHits({ texts: [...(pipe.value.contentKept || []), ...freeLines.value.map(l => l.text)], mats, warning: p.healthWarning, list: db.value.conflicts || DEMO_CONFLICTS })
  })
  /** az összefoglaló sorához tartozó ütközések (piros jelzés a mondat mellett) */
  const lineConf = (text: string) => lineConflicts(text, conflicts.value)
  /* ---------- v2.11c 10. pont 3.: a következő teendő időpont-javaslata az összefoglalóból is elfogadható (mentéskor lefoglalódik) ---------- */
  const nextSlots = computed(() => suggestList.value.filter(g => isNextStep(g)).map(g => ({ g, slot: g.book || sugSlot(g) })).filter((v): v is { g: SugDraft; slot: { date: string; time: string } } => !!v.slot))
  function acceptSlot(key: string, on = true) {
    const x = s.value, g = suggestList.value.find(v => v.key === key); if (!x || !g) return
    setSuggestion(key, { book: on ? sugSlot(g) : null })
  }
  /** 4a: a legutóbb törölt sor – néhány másodpercig visszavonható */
  const sumUndo = ref<{ id: string; text: string; until: number } | null>(null)
  let undoTimer: ReturnType<typeof setTimeout> | null = null
  function sumAct(id: string, act: 'ok' | 'del' | 'edit', text?: string) {
    const x = s.value; if (!x) return
    const line = summaryLines.value.find(l => l.id === id)
    if (act === 'ok') x.sumOk = [...new Set([...(x.sumOk || []), id])]
    else if (act === 'del') {
      x.sumDel = [...new Set([...(x.sumDel || []), id])]
      sumUndo.value = { id, text: line?.text || '', until: Date.now() + 6000 }
      if (undoTimer) clearTimeout(undoTimer)
      undoTimer = setTimeout(() => { sumUndo.value = null }, 6000)
    } else x.sumEdit = { ...(x.sumEdit || {}), [id]: String(text ?? '') }
    // 7. alpont: a törölt / átírt AI-mondat a javítási naplóba (regressziós példa)
    const wasAi = id.startsWith('dev:') || line?.mark === 'ai'
    if (act !== 'ok' && wasAi) dictStore().addLog({ source: 'auto', kind: 'osszefoglalo-ai', raw: line?.src ? `${line.text} [forrás: ${line.src}]` : line?.text || '', interpreted: '', final: act === 'del' ? '(törölve)' : String(text ?? ''), recognizer: x.dict.recognizer })
  }
  function sumUndoDel() {
    const x = s.value, u = sumUndo.value; if (!x || !u) return
    x.sumDel = (x.sumDel || []).filter(v => v !== u.id); sumUndo.value = null
  }
  function setSumLayDev(on: boolean) { if (s.value) s.value.sumLayDev = on }
  function setSumLayFree(on: boolean) { if (s.value) s.value.sumLayFree = on }
  function forceLay(id: string, on = true) { const x = s.value; if (!x) return; x.sumLayForce = on ? [...new Set([...(x.sumLayForce || []), id])] : (x.sumLayForce || []).filter(v => v !== id) }
  /** 6. alpont: a szabad mondatok laikus változata – bekerül-e, és ha nem, miért (jelölve felajánlva) */
  const layFree = computed(() => {
    const x = s.value; if (!x) return []
    return freeLines.value.filter(l => !(x.sumDel || []).includes(l.id)).map(l => {
      const ed = x.sumEdit?.[l.id]
      const c = ed !== undefined ? layCheck(ed) : null
      const lay = c ? c.text : l.lay || l.src
      const flag = c ? c.flagged : l.layFlag
      const forced = (x.sumLayForce || []).includes(l.id)
      return { id: l.id, cat: l.cat, section: l.section, text: lay, flag, included: layIncluded({ cat: l.cat, layFlag: flag }, { otherOn: !!x.sumLayFree, forced }), forced }
    })
  })
  /** van-e mit az AI-nak megfogalmaznia (eltérés vagy szabad közlés), amit még nem küldtünk el */
  const sumNeedsAi = computed(() => {
    const ids = [...sumDevs.value.map(v => 'dev:' + v.item), ...freeStmts.value.map(f => f.id)]
    const sent = s.value?.sumAi?.sent || []
    return ids.length > 0 && (!s.value?.sumAi || s.value.sumAi.state === 'err' || ids.some(i => !sent.includes(i)))
  })
  /** az AI megfogalmazza az eltérés-mondatokat és a szabad közléseket (a meglévő AI-értelmezés kapcsolójával); kikapcsolva / hibánál a sablonmondat, illetve a forrásmondat szó szerint marad */
  async function runSumAi() {
    const x = s.value, d = dictStore(); if (!x || !d.s.prefs.ai || typeof navigator === 'undefined' || !navigator.onLine) return
    // v2.13 4. pont: a mondatokból a betegazonosítók kiszűrve (a számellenőrzés az eredeti mondattal fut)
    const facts = [...sumDevs.value.map(v => ({ id: 'dev:' + v.item, text: v.text, kind: 'dev' })), ...freeStmts.value.map(f => ({ id: f.id, text: f.text, kind: 'free', cat: f.cat }))].slice(0, 8)
    const sentFacts = facts.map(f => ({ ...f, text: stripIds(f.text, patient.value) }))
    const t0 = Date.now(), user = docName(x.doctorId)
    if (!facts.length) return
    const prevCalls = x.sumAi?.calls || []
    x.sumAi = { state: 'run', lines: x.sumAi?.lines || {}, free: x.sumAi?.free || {}, sent: facts.map(f => f.id), calls: prevCalls }
    const body = JSON.stringify({ facts: sentFacts, lay: true })
    try {
      const r = await fetch('/api/osszefoglalo/javaslat', { method: 'POST', headers: { 'content-type': 'application/json', 'x-molio-device': d.s.deviceId }, body })
      const raw = await r.text().catch(() => '')
      let j: { ok?: boolean; lines?: Record<string, string>; lay?: Record<string, string>; usage?: unknown; error?: string } | null = null
      try { j = raw ? JSON.parse(raw) : null } catch { j = null }
      const outChars = Object.values(j?.lines || {}).join('').length + Object.values(j?.lay || {}).join('').length
      const tokens = (j as { tokens?: TokenUse } | null)?.tokens || tokenUse(j?.usage, body.length + 900, outChars)
      logAiCall({ fn: 'osszefoglalo-mondatok', model: (j as { model?: string } | null)?.model || '', user, ok: !!(j?.ok && j.lines), ms: Date.now() - t0, ...(j?.ok && j.lines ? {} : { err: aiErrOf({ status: r.status, exhausted: !!(j as { exhausted?: boolean } | null)?.exhausted, limited: !!(j as { limited?: boolean } | null)?.limited, parse: !j }), status: r.status }) })
      if (!j?.ok || !j.lines) {
        x.sumAi = { state: 'err', lines: {}, free: {}, sent: facts.map(f => f.id), error: j?.error || `HTTP ${r.status}`, calls: [...prevCalls, { at: new Date().toISOString(), ids: facts.map(f => f.id), sentences: facts.map(f => f.text), tokens, ok: false, error: j?.error || `HTTP ${r.status}`, checks: [] }] }
        return
      }
      const clip = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 240) : undefined)
      const lines: Record<string, string> = {}, free: Record<string, { text?: string; lay?: string }> = {}
      for (const f of facts) {
        const t = clip(j.lines[f.id]), l = clip(j.lay?.[f.id])
        if (f.kind === 'dev') { if (t) lines[f.id] = t } else free[f.id] = { text: t, lay: l }
      }
      const checks = facts.filter(f => f.kind === 'free' && free[f.id]?.text).map(f => { const c = numberCheck(free[f.id]!.text!, f.text); return { id: f.id, ok: c.ok, missing: c.missing } })
      x.sumAi = { state: 'done', lines, free, sent: facts.map(f => f.id), calls: [...prevCalls, { at: new Date().toISOString(), ids: facts.map(f => f.id), sentences: facts.map(f => f.text), tokens, ok: true, checks }] }
    } catch (e) { logAiCall({ fn: 'osszefoglalo-mondatok', model: '', user, ok: false, ms: Date.now() - t0, err: 'other' }); x.sumAi = { state: 'err', lines: {}, free: {}, sent: facts.map(f => f.id), error: String((e as Error)?.message || e), calls: prevCalls } }
  }
  /* ---------- v2.13 9. pont: AI által írt szakmai kezelési összefoglaló (folyó szöveg) – mentéskor a kartonba, orvosi jóváhagyással ---------- */
  const docName = (id: string) => db.value.doctors.find(d => d.id === id)?.name || 'demó'
  /** a bemenet: a diktált (megtartott) szöveg és a rögzített tények (a tételes összefoglaló sorai); a fogak az elvégzett tételekből */
  const proSrc = computed(() => {
    const x = s.value; if (!x) return { dictated: '', facts: [] as string[], teeth: [] as number[], surfaces: {} as Record<number, Surface[]> }
    // v2.14 3. pont (B-071): a felszín a tételből, hivatalos alakban („meziális-okkluzális (MO)”) – az AI ezt használja, az ellenőrző szabály ezzel veti össze
    const surf: Record<number, Surface[]> = {}
    doneItems.value.forEach(i => { if (i.tooth && i.surfaces.length) surf[i.tooth] = SURFACE_ORDER.filter(v => i.surfaces.includes(v) || surf[i.tooth!]?.includes(v)) })
    // v2.14 6. pont: lezárt kezelés szerkesztésekor a mentett diktált szöveg a forrás (a kifejezett ↻-hez és az ellenőrzéshez)
    // v2.16 (B-081): a nézetváltó mondatok nélkül (az AI-hívás szövegébe nem kerülnek)
    // v2.18 (B-090): az elvégzett tételek kulcsszavai – a kezelést leíró mondat nem vehető ki egészében (csak jelez)
    const doneKw = [...new Set(doneItems.value.flatMap(i => db.value.types.find(t => t.id === i.typeId)?.kw || []))]
    // B-152: a megválaszolatlan (Tisztázandó) tétel tagmondata nem megy az AI-nak
    const teeth = [...new Set(doneItems.value.map(i => i.tooth).filter((n): n is number => !!n))].sort((a, b) => a - b)
    return { dictated: stripHeld(dropViewCmds(x.recordId ? x.text : keptText(x)), heldOps(), teeth), facts: [...summaryLines.value.map(l => `${l.section}: ${l.text}`), ...(consents.value.length ? [`Aláírt beleegyező nyilatkozat: ${consents.value.map(c => c.title).join(', ')}`] : []), ...surfaceFacts(surf)], teeth, surfaces: surf, doneKw }
  })
  /** B-152: a megválaszolatlan tételek – új kezelésnél a nyitott kérdésekből, lezártnál a karton Tisztázandó tételeiből */
  function heldOps() {
    const x = s.value; if (!x) return []
    return x.recordId ? openClarify(db.value.records.find(r => r.id === x.recordId) || {}) : clarifyNow.value
  }
  /** v2.14 7. pont (B-075): a lenyomat csak a diktálásból, a tételekből és az anyagokból – a megfogalmazott mondatok (AI-mondatok) elkészülte nem indít újragenerálást */
  const proSig = computed(() => {
    const x = s.value; if (!x) return ''
    return proSignature({ dictated: x.recordId ? x.text : keptText(x), items: doneItems.value, mats: rows.value.filter(r => r.checked && r.qty > 0).map(r => ({ item: r.id, qty: r.qty })) })
  })
  /** az ellenőrző szabály: az aktuális (szerkesztett) szöveg a tételekkel és a diktálással összevetve; eltérésnél jelzés */
  const proCheck = computed(() => {
    const t = s.value?.pro?.text
    return t ? checkProSummary(t, proSrc.value) : null
  })
  // v2.18 (B-090): a „frissül” (wait) állapot mindig új generálást kér
  const proNeedsAi = computed(() => !!s.value && !s.value.recordId && (proSrc.value.facts.length > 0 || !!proSrc.value.dictated.trim()) && (!s.value.pro || s.value.pro.state === 'wait' || (s.value.pro.state !== 'run' && !s.value.pro.edited && s.value.pro.sig !== proSig.value)))
  /* ---------- v2.18 (B-090): az AI-összefoglaló automatikus újragenerálása a tételek / anyagok módosítása után ----------
   * Az utolsó tétel- / anyagmódosítás után proDelay ms-mal (alapból 3 mp) egyetlen AI-hívás; addig a régi szöveg nem látszik („frissül…”).
   * Mentéskor a flushPro azonnal indítja (vagy megvárja) a generálást; túl hosszú várakozásnál (20 mp) hibaág: az AI-bekezdés üres. */
  const PRO_DELAY_KEY = 'molio.proDelayMs'
  const readDelay = () => { try { return parseDelay(typeof localStorage !== 'undefined' ? localStorage.getItem(PRO_DELAY_KEY) : null) } catch { return PRO_DELAY_DEFAULT } }
  /** az újragenerálás késleltetése (ms) – a teszt ágon a fejlesztői részletekben állítható */
  const proDelay = ref(readDelay())
  function setProDelay(ms: number) {
    const v = Math.max(0, Math.min(60000, Math.round(Number(ms) || 0)))
    proDelay.value = v
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(PRO_DELAY_KEY, String(v)) } catch { /* privát mód */ }
  }
  /** a tételek és a bejelölt anyagok lenyomata (a diktálás nélkül) */
  const proItemSig = computed(() => (s.value ? proSignature({ dictated: '', items: doneItems.value, mats: rows.value.filter(r => r.checked && r.qty > 0).map(r => ({ item: r.id, qty: r.qty })) }) : ''))
  let proTimer: ReturnType<typeof setTimeout> | null = null
  /** fut-e a késleltetés (a 3 mp még nem telt le) */
  const proTimerOn = ref(false)
  let proRunSeq = 0
  function clearProTimer() { if (proTimer) clearTimeout(proTimer); proTimer = null; proTimerOn.value = false }
  function scheduleProRegen() {
    clearProTimer()
    proTimerOn.value = true
    proTimer = setTimeout(() => {
      proTimer = null; proTimerOn.value = false
      const x = s.value; if (!x || x.recordId || x.pro?.state !== 'wait') return
      void runProSum()
      // a laikus változat (az eltérés- és szabad mondatok) – csak ha új mondat vár megfogalmazásra
      if (sumNeedsAi.value && x.sumAi?.state !== 'run') void runSumAi()
    }, proDelay.value)
  }
  /** a régi szöveg elrejtése és az újragenerálás ütemezése (csak ha már készült / készül AI-szöveg) */
  function proItemsChanged(sig: string) {
    const x = s.value; if (!x || x.recordId || !x.pro) return
    const p = x.pro
    const had = !!p.ai || p.state === 'run' || p.state === 'wait' || p.prevAi !== undefined
    if (!had) return
    if (p.isig === sig && p.state !== 'wait') return
    x.pro = { state: 'wait', ai: null, text: null, sig: p.sig, isig: p.isig, prevAi: p.ai ?? p.prevAi ?? null }
    scheduleProRegen()
  }
  watch(proItemSig, sig => proItemsChanged(sig))
  /** várakozik-e az összefoglaló (késleltetés, „frissül…”, fut) */
  const proPending = computed(() => !!s.value && !s.value.recordId && (proTimerOn.value || s.value.pro?.state === 'wait' || s.value.pro?.state === 'run'))
  /**
   * Mentéskor: ha a generálás még fut, vagy a késleltetés még nem telt le, vagy a szöveg nem a mostani adatokhoz készült – azonnal indul, és megvárjuk.
   * Túl hosszú várakozásnál (limit) hibaág: az AI-bekezdés üres, a tényrész mentődik. Visszaad: 'none' (nem kellett), 'done', 'err'.
   */
  async function flushPro(limit = PRO_WAIT_LIMIT): Promise<'none' | 'done' | 'err'> {
    const x = s.value; if (!x || x.recordId) return 'none'
    if (proTimerOn.value && x.pro?.state !== 'wait') proItemsChanged(proItemSig.value)
    const need = proTimerOn.value || x.pro?.state === 'wait' || x.pro?.state === 'run' || proNeedsAi.value
    if (!need) return 'none'
    clearProTimer()
    if (x.pro?.state !== 'run') void runProSum()
    const t0 = Date.now()
    while (s.value === x && (x.pro?.state === 'run' || x.pro?.state === 'wait') && Date.now() - t0 < limit) await new Promise(r => setTimeout(r, 50))
    if (s.value !== x) return 'err'
    if (x.pro?.state === 'run' || x.pro?.state === 'wait') {
      // hibaág: a régi szöveg nem menthető; a később érkező válasz sem kerül be
      x.pro = { state: 'err', ai: null, text: null, error: 'az összefoglaló generálása túl sokáig tartott', sig: proSig.value, isig: proItemSig.value }
      return 'err'
    }
    return x.pro?.state === 'done' && x.pro.text ? 'done' : 'err'
  }
  async function runProSum(force = false) {
    // v2.14 6. pont: lezárt kezelésnél csak kifejezett ↻-re (force) – a szerkesztés mentése nem generál újra
    const x = s.value, d = dictStore(); if (!x || (x.recordId && !force)) return
    if (!force && !proNeedsAi.value) return
    if (!x.recordId) clearProTimer()
    const prevAi = x.pro?.ai || x.pro?.prevAi || null
    // AI kikapcsolva / offline: nincs AI-szöveg – a kartonba a tételes (sablonos) összefoglaló kerül, nincs blokkoló hiba
    if (!d.s.prefs.ai || typeof navigator === 'undefined' || !navigator.onLine) { x.pro = { state: 'err', ai: null, text: null, error: 'az AI nem elérhető', sig: proSig.value, isig: proItemSig.value }; return }
    const sig = proSig.value, isig = proItemSig.value, runId = ++proRunSeq
    // v2.18 (B-090): új kezelésnél a régi szöveg a generálás alatt nem látszik („frissül…”); lezárt kezelésnél (↻) a mentett szöveg marad
    x.pro = x.recordId
      ? { ...(x.pro?.saved ? { saved: true } : {}), state: 'run', ai: x.pro?.ai ?? null, text: x.pro?.text ?? null, sig, runId }
      : { state: 'run', ai: null, text: null, sig, isig, runId, ...(prevAi ? { prevAi } : {}) }
    const t0 = Date.now(), user = docName(x.doctorId)
    try {
      const r = await fetch('/api/osszefoglalo/szakmai', { method: 'POST', headers: { 'content-type': 'application/json', 'x-molio-device': d.s.deviceId }, body: JSON.stringify(proInput(proSrc.value, patient.value)) })
      const j = await r.json().catch(() => null) as { ok?: boolean; text?: string; model?: string; exhausted?: boolean; limited?: boolean } | null
      const ok = !!(r.ok && j?.ok && j.text?.trim())
      logAiCall({ fn: 'szakmai-osszefoglalo', model: j?.model || '', user, ok, ms: Date.now() - t0, ...(ok ? {} : { err: aiErrOf({ status: r.status, exhausted: !!j?.exhausted, limited: !!j?.limited, parse: !j }), status: r.status }) })
      // v2.18 (B-090): a közben elavult hívás (újabb tétel- / anyagmódosítás, időtúllépés) eredménye nem kerül be
      if (s.value !== x || x.pro?.runId !== runId) return
      // lezárt kezelésnél (↻) hibánál a mentett szöveg marad
      if (!ok) { x.pro = x.recordId && prevAi !== null ? { ...x.pro!, state: 'done', error: 'az AI nem érhető el' } : { state: 'err', ai: null, text: null, error: j?.exhausted ? 'a mai AI-keret elfogyott' : 'az AI nem érhető el', sig, isig }; return }
      // v2.14 3. pont (B-071): az elírt / ismeretlen felszín-szakkifejezés a tételből vett hivatalos alakra cserélődik (a csere látszik)
      const fx0 = fixSurfaceTerms(j!.text!.trim().slice(0, 1500), proSrc.value.surfaces)
      // v2.15 5. pont (B-080): a saját (laikus) felszínnév („közép és harapó felszínén”) a tételből vett hivatalos alakra cserélődik (a csere látszik)
      const fl = fixLaySurfaces(fx0.text, proSrc.value.surfaces)
      const fx = { text: fl.text, fixes: [...fx0.fixes, ...fl.fixes] }
      // v2.18 (B-090): a kitalált klinikai tartalmú mondat (panasz, jelentkezés oka, diagnózis – nem hangzott el, a tételekben sincs) automatikusan kikerül
      const cut0 = dropFabricated(fx.text, proSrc.value)
      // B-152: ki nem mondott fog és a megválaszolatlan tétel mondata kiesik
      const scr = screenProText(cut0.text, proSrc.value, heldOps(), db.value.types)
      const cut = { removed: [...cut0.removed, ...scr.removed] }, t = scr.text
      if (!t) { x.pro = { state: 'err', ai: null, text: null, error: 'az AI válasza nem a diktálást foglalja össze', sig, isig }; return }
      // v2.14 7. pont: ha már volt elkészült összefoglaló, és most a módosult bemenet miatt újra elkészült, az látható jelölést kap
      x.pro = { ...(x.pro?.saved ? { saved: true } : {}), state: 'done', ai: t, text: t, model: j!.model || '', sig, ...(x.recordId ? {} : { isig }), ...(fx.fixes.length ? { fixes: fx.fixes } : {}), ...(cut.removed.length ? { removed: cut.removed } : {}), ...(prevAi && prevAi !== t ? { refreshed: true } : {}) }
    } catch {
      logAiCall({ fn: 'szakmai-osszefoglalo', model: '', user, ok: false, ms: Date.now() - t0, err: 'other' })
      if (s.value === x && x.pro?.runId === runId) x.pro = x.recordId && prevAi !== null ? { ...x.pro!, state: 'done', error: 'az AI nem érhető el' } : { state: 'err', ai: null, text: null, error: 'az AI nem érhető el', sig, isig }
    }
  }
  /** v2.18 (B-090): a szakmai összefoglaló mondatainak forrása (diktálás / tétel / csomag szerint bejelölt anyag) – fejlesztői részletek */
  const proSources = computed(() => {
    const x = s.value, t = x?.pro?.text; if (!x || !t) return []
    const tw = doneItems.value.flatMap(i => (db.value.types.find(v => v.id === i.typeId)?.kw || []).map(k => norm(k).replace(/\*$/, '')))
    const pkg = rows.value.filter(r => r.checked && r.qty > 0 && r.st === 'pkg').flatMap(r => { const it = db.value.items.find(i => i.id === r.id); return [...(it?.kw || []).map(k => norm(k).replace(/\*$/, '')), ...(it ? [norm(it.name).split(/[^a-z0-9]+/)[0] || ''] : [])] })
    return proSentenceSources(t, { dictated: proSrc.value.dictated, itemWords: tw, pkgWords: pkg, teeth: proSrc.value.teeth })
  })
  /** az orvos szerkeszti a szakmai összefoglalót (mentés előtt); az átírt mondat orvosi szövegnek számít */
  function setProText(t: string) {
    const x = s.value; if (!x) return
    const base = x.pro || { state: 'done' as const, ai: null, text: null }
    x.pro = { ...base, text: t, edited: (t || '').trim() !== (base.ai || '').trim(), refreshed: false }
  }
  /** az AI-szöveg visszaállítása (az orvosi módosítás elvetése) */
  function resetProText() { const x = s.value; if (x?.pro?.ai) x.pro = { ...x.pro, text: x.pro.ai, edited: false } }
  /** v2.13 10. pont C: a záró összesítőben szerkesztett laikus e-mail szöveg */
  function setInfoEdit(t: string | undefined) { const x = s.value; if (x) x.infoEdit = t }
  /** 8. alpont: a Fejlesztői részletek adatai */
  const sumDiag = computed(() => {
    const a = s.value?.sumAi
    return {
      aiAllapot: a?.state || 'nem futott', hiba: a?.error || null,
      // v2.18 (B-090): a szakmai összefoglaló mondatonkénti forrása (diktálás / tétel / csomag) – csak a teszt ágon, a fejlesztői részletekben
      szakmaiForras: proSources.value.map(x => `„${x.text}” ← ${x.src.join(', ')}`),
      szakmaiKivett: s.value?.pro?.removed || [],
      szakmaiKeslelt: `${proDelay.value} ms`,
      // v2.11c 13. pont: a több diktálásból felismert pontosítások (a későbbi érvényes)
      pontositasok: corrs.value.map(c => (c.kind === 'tooth' ? `fog ${c.from} → ${c.to}` : `${c.item} → ${c.to}`) + ` („${c.src}”)`),
      utkozesek: conflicts.value.map(h => `${h.drug} (${h.group}) ↔ ${h.warning} [${h.sens}; ${h.via}]`),
      // v2.16 (B-081): a váltószóként kiszűrt (csak a nézetet váltó) mondatok
      valtoszokentKiszurve: pipe.value.commands || [],
      szabadKozlesek: freeLines.value.map(l => ({ mondat: l.src, kategoria: l.cat, sor: l.section, jeloles: l.mark, ai: a?.free?.[l.id]?.text || null, szamellenorzes: l.check ? (l.check.ok ? 'rendben' : `elvetve – hiányzó szám: ${l.check.missing.join(', ')}`) : 'nem volt AI-mondat', laikus: l.lay, laikusSzakszo: l.layFlag })),
      hivasok: (a?.calls || []).map(c => ({ ido: c.at, mondatok: c.sentences, bemenoToken: c.tokens.in, kimenoToken: c.tokens.out, tokenszam: c.tokens.exact ? 'a Workers AI usage-e' : 'becslés karakterszámból (kb. 4 karakter / token)', siker: c.ok, hiba: c.error || null, szamellenorzes: c.checks })),
    }
  })

  /* ---------- ⚠ jelzések: egyetlen ellenőrzés a mentés előtt (spec v2.3, 5., 9., 10., 13., 15., 17. pont) ---------- */
  const pl = (l: { tooth: number | null; typeId: string }[]): PairLite[] => l.map(p => ({ tooth: p.tooth, typeId: p.typeId }))
  const reviewC = computed<DictFlag[]>(() => {
    const x = s.value; if (!x || x.recordId) return []
    const d = dictStore()
    const plan = x.planItems
    return reviewFlags({
      text: pipe.value.text, done: pl(itemParse.value.done.filter(d => !(d.tooth === null && pendingToothTypes.value.has(d.typeId)))), planItems: pl(plan), finalItems: pl(doneAll.value),
      status: patients.latestStatus(x.patientId)?.teeth || {}, types: db.value.types, catalog: db.value.items, qty: parsed.value.qty,
      pkg: pkgForItems(db.value, doneAll.value), history: db.value.records.flatMap(r => r.materials.map(m => ({ item: m.item, qty: m.qty }))), compat: d.s.compat,
    })
  })
  const aiFlags = computed<DictFlag[]>(() => [...aiItemFlags.value, ...aiMatFlags.value])
  const aiItemFlags = computed<DictFlag[]>(() => {
    const x = s.value; if (!x || x.ai.state !== 'done' || x.recordId) return []
    const out: DictFlag[] = []
    const k = (t: number | null, id: string) => `${t ?? 0}:${id}`
    const lab = (t: number | null, id: string) => `${t ? toothLabel(t) + ' – ' : ''}${db.value.types.find(v => v.id === id)?.name || id}`
    const ai = x.ai.items.filter(i => i.status === 'done'), rule = doneAll.value
    // v2.20 (B-102), v2.21 (B-108): a rokon művelet eltérése egy kérdés két választással; a híd tagjai egy tétel; B-107: a kiesett AI-tétel miatt a szabály tétele nem „hiányzó”
    const nm = (id: string) => db.value.types.find(v => v.id === id)?.name || id
    const df = aiDiff(ai, rule, db.value.types, itemParse.value.done, x.ai.dropped || [], { text: parseText.value, literal: r => itemParse.value.done.some(p => p.tooth === r.tooth && p.typeId === r.typeId) && !inferred.value.some(p => p.why === 'felszin' && p.tooth === r.tooth && p.typeId === r.typeId) })
    df.swap.forEach(({ rule: r, ai: i }) => {
      const [rl, al] = pairLabels(nm(r.typeId), nm(i.typeId))
      out.push({ key: `ai:~${k(r.tooth, i.typeId)}:${r.typeId}`, kind: 'ai', title: `${r.tooth ? toothLabel(r.tooth) + ' – ' : ''}${rl} vagy ${al}?`, choices: [{ id: 'rule', label: rl }, { id: 'ai', label: al, hint: 'AI' }], data: { swap: r.key, tooth: r.tooth, typeId: i.typeId, add: true } })
    })
    df.aiOnly.forEach(i => out.push({ key: 'ai:+' + k(i.tooth, i.typeId), kind: 'ai', title: `AI szerint: ${lab(i.tooth, i.typeId)}`, detail: 'A szabályalapú értelmezés ezt a tételt nem találta.', choices: [{ id: 'rule', label: 'Szabály szerint: nem szerepel' }, { id: 'ai', label: 'AI szerint: ' + lab(i.tooth, i.typeId) }], data: { tooth: i.tooth, typeId: i.typeId, add: true } }))
    df.ruleOnly.forEach(i => out.push({ key: 'ai:-' + k(i.tooth, i.typeId), kind: 'ai', title: `Szabály szerint: ${lab(i.tooth, i.typeId)}`, detail: 'Az AI ezt a tételt nem találta.', choices: [{ id: 'rule', label: 'Szabály szerint: ' + lab(i.tooth, i.typeId) }, { id: 'ai', label: 'AI szerint: nem szerepel' }], data: { key: i.key, add: false } }))
    return out
  })
  const aiMatFlags = computed<DictFlag[]>(() => {
    const x = s.value; if (!x || x.ai.state !== 'done' || x.recordId) return []
    const out: DictFlag[] = []
    // v2.4 2. pont: anyagnál csak a jelentős eltérés kockázatos (a két érték aránya legalább 2-szeres, vagy az AI olyan anyagot ad, ami a szabály szerint nincs); a kisebb eltérés halvány jelzés
    x.ai.materials.forEach(m => {
      const r = rows.value.find(v => v.id === m.item); const it = db.value.items.find(v => v.id === m.item); if (!it || x.overrides[m.item] !== undefined) return
      if (!r || !r.checked) { out.push({ key: 'ai:m:' + m.item, kind: 'ai', title: `AI szerint: ${it.name} ${m.qty} ${it.unit}`, detail: 'A szabályalapú értelmezés ezt az anyagot nem találta.', choices: [{ id: 'rule', label: 'Szabály szerint: nem szerepel' }, { id: 'ai', label: `AI szerint: ${m.qty} ${it.unit}` }], data: { item: m.item, qty: m.qty, add: true } }); return }
      if (Math.abs(r.qty - m.qty) > 1e-9 && significantQty(r.qty, m.qty)) out.push({ key: 'ai:q:' + m.item, kind: 'ai', title: `${shortMatName(it.name)}: jelentősen eltérő mennyiség`, choices: [{ id: 'rule', label: `Szabály szerint: ${r.qty} ${it.unit}` }, { id: 'ai', label: `AI szerint: ${m.qty} ${it.unit}` }], data: { item: m.item, qty: m.qty } })
    })
    return out
  })
  /** v2.4 2. pont: „jelentős” mennyiségi eltérés – a két érték aránya legalább 2-szeres (később felülvizsgálandó) */
  const significantQty = (a: number, b: number) => { const lo = Math.min(a, b), hi = Math.max(a, b); return lo <= 0 ? hi > 0 : hi / lo >= 2 }
  /** v2.4 2. pont: a nem kockázatos AI-eltérés halvány jelzés a soron („AI szerint: 1 db”), egy koppintással átvehető; nem blokkol */
  const aiSoft = computed<Record<string, number>>(() => {
    const x = s.value; const out: Record<string, number> = {}
    if (!x || x.ai.state !== 'done' || x.recordId) return out
    x.ai.materials.forEach(m => { const r = rows.value.find(v => v.id === m.item); if (r && r.checked && x.overrides[m.item] === undefined && Math.abs(r.qty - m.qty) > 1e-9 && !significantQty(r.qty, m.qty)) out[m.item] = m.qty })
    return out
  })
  function takeAiSoft(item: string) {
    const x = s.value; const q = aiSoft.value[item]; if (!x || q === undefined) return
    const before = rows.value.find(r => r.id === item)?.qty
    x.overrides[item] = q; confirmRow(item)
    const d = dictStore(); d.s.aiStats.diffs++; d.s.aiStats.aiRight++
    d.addLog({ source: 'auto', kind: 'ai-halvany', raw: x.dict.live || x.text, interpreted: pipe.value.text, final: `${item}: ${before} → ${q} (AI halvány jelzés átvéve)`, recognizer: x.dict.recognizer, ai: { on: true, agree: false, picked: 'ai' } })
  }
  const flags = computed<DictFlag[]>(() => {
    const seen = new Set<string>()
    // v2.22 (B-116): a fogállapotként mondott amalgámtömés nem új anyag
    const said = norm(parseText.value)
    return [...pipe.value.flags.filter(f => !f.data?.fill || said.includes(String(f.data.heard))), ...reviewC.value, ...aiFlags.value].filter(f => (seen.has(f.key) ? false : (seen.add(f.key), true)))
  })
  /** v2.4 2. pont 3.: a már kézzel javított érték nem kérdez újra (a felhasználó döntött) */
  const manuallyFixed = (f: DictFlag) => { const it = f.data?.item as string | undefined; return !!it && ['qty', 'life', 'ai'].includes(f.kind) && s.value?.overrides[it] !== undefined }
  const pendingFlags = computed(() => flags.value.filter(f => !s.value?.resolved[f.key] && !manuallyFixed(f)).concat(macroQuestions.value))
  /** v2.4 15. pont 5.: hiányzó fogszám a rövidítésnél – egyetlen kérdés a fogszám-választóval; kétértelmű elhagyás – rákérdezés */
  const macroQuestions = computed<DictFlag[]>(() => {
    const x = s.value; if (!x || x.recordId) return []
    const out: DictFlag[] = []
    macroHits.value.forEach(h => {
      if (h.needsTooth && !x.macroTooth[h.key]) out.push({ key: h.key + ':tooth', kind: 'macro', title: `„${h.name}” – melyik fog?`, detail: 'A rövidítés fogszámos tételt tartalmaz, de fogszám nem hangzott el.', choices: [], data: { hit: h.key, ask: 'tooth' } })
      if (h.ambiguousOmit && x.macroOmit[h.key] === undefined) out.push({ key: h.key + ':omit', kind: 'macro', title: `„${h.ambiguousOmit.phrase} nélkül” – melyik tétel maradjon ki?`, choices: h.ambiguousOmit.candidates.map(i => ({ id: String(i), label: lineName(h.lines[i]!) })), data: { hit: h.key, ask: 'omit' } })
    })
    return out
  })
  const lineName = (l: { kind: string; id: string }) => (l.kind === 'type' ? db.value.types.find(t => t.id === l.id)?.name : db.value.items.find(i => i.id === l.id)?.name) || l.id
  /* =====================================================================
   * v2.25 5. pont 1., 1a.: a kérdések egy helyen (fog › kezelés › anyag), a többi nem értett rész egy összecsukott sorban
   * ===================================================================== */
  /** egy szövegrész felismert tartalma – ugyanazzal a lánccal, mint a kezelésé */
  const clauseCache = new Map<string, { teeth: number[]; types: string[]; mats: string[]; unknown: string[]; facts: boolean; flags: string[] }>()
  let clauseVocab: unknown = null
  function clauseInfo(raw: string) {
    if (clauseVocab !== vocab.value || clauseCache.size > 400) { clauseCache.clear(); clauseVocab = vocab.value }
    const hit = clauseCache.get(raw); if (hit) return hit
    const p = preprocess(raw, { vocab: vocab.value, contentFilter: false, materials: db.value.items, types: db.value.types }), st = { types: db.value.types, items: db.value.items }
    const a = analyze(p.text, st), it = analyzeItems(p.text, st, { wiseSaid: /bolcsesseg/.test(norm(raw)) }), mats = [...Object.keys(a.qty), ...Object.keys(a.rel), ...(a.typeMat || []), ...(a.nextMats || [])]
    const r = { teeth: a.teeth, types: [...new Set([...it.done, ...it.suggested].map(q => q.typeId))], mats, unknown: p.unknown, flags: p.flags.filter(f => f.kind === 'material' || f.kind === 'similar').map(f => String(f.data?.heard || f.data?.word || '')),
      facts: a.teeth.length > 0 || a.types.length > 0 || mats.length > 0 || it.suggested.length > 0 || a.orphanSurfaces.length > 0 || sentenceHasFacts(raw) }
    clauseCache.set(raw, r); return r
  }
  /** v2.28 2. pont 3.: a római számmal mondott fokozat („III. fokozat”) pontja nem mondathatár */
  const cleanedText = () => (pipe.value.cleaned || '').replace(/(?<![\p{L}\d])(I{1,3})\.\s*(fokozat)/giu, '$1 $2')
  const rawClauses = computed(() => cleanedText().split(/[.!?;,\n]+(?!\d)/).map(c => c.trim()).filter(Boolean))
  /** az elhangzott szövegrész: hosszú, írásjel nélküli szövegnél csak a szó környezete */
  const around = (c: string, hit: (w: string, i: number, l: string[]) => boolean) => {
    const w = c.split(/\s+/); if (w.length <= 9) return c
    const k = w.findIndex((v, i) => hit(norm(v).replace(/[^a-z0-9]/g, ''), i, w)); if (k < 0) return w.slice(0, 9).join(' ') + '…'
    return `${k > 4 ? '…' : ''}${w.slice(Math.max(0, k - 4), k + 4).join(' ')}${k + 4 < w.length ? '…' : ''}`
  }
  const kwsOf = (id: string) => (db.value.types.find(t => t.id === id)?.kw || []).map(k => norm(k).replace(/\*.*$/, '').split(' ')[0]!).filter(k => k.length >= 3)
  const heardType = (id: string) => { const k = kwsOf(id), hit = (w: string) => k.some(v => w.startsWith(v.slice(0, 6))); const l = rawClauses.value.filter(c => clauseInfo(c).types.includes(id) || clauseInfo(c).types.some(t => db.value.types.find(v => v.id === id)?.variantOf === t)); const c = l.find(v => !clauseInfo(v).teeth.length) || l[0]; return c ? around(c, hit) : (pipe.value.cleaned || '').slice(0, 80) }
  const heardWord = (w: string) => { const f = w.split(' ')[0]!, c = rawClauses.value.find(v => norm(v).replace(/[^a-z0-9 ]/g, ' ').includes(f)); return c ? around(c, v => v.startsWith(f)) : w }
  const tnm = (id: string): string => (db.value.types.find(t => t.id === id)?.name.split(',')[0] || id).replace(/\s*\([^)]*\)/g, '')
  const inm = (id: string) => db.value.items.find(i => i.id === id)?.name.split(/[,(]/)[0]!.trim() || id
  type Ask = AskQ & { run: (c: string) => void }
  /** B-171: „a másik oldalon”, „a túloldalon”, „a szemközti oldalon”, „az ellenoldalon” */
  const OTHER_SIDE_RE = /(?:masik|szemkozti|ellentetes|tulso) oldal|tuloldal|ellenoldal/
  const toothCh = (l: number[]) => [...new Set(l)].slice(0, 4).map(n => ({ id: String(n), label: String(n) }))
  /** a fog nélkül maradt, foghoz kötött elvégzett műveletek (amelyeket a kezelés egyetlen fogához sem lehetett egyértelműen kötni) */
  const unplaced = computed(() => {
    const x = s.value; if (!x || x.recordId) return [] as string[]
    const d = itemParse.value.done
    return [...new Set(d.filter(p => p.tooth === null && p.invalid === undefined && isBound(p.typeId) && !pendingToothTypes.value.has(p.typeId) && !x.rmPairs.includes(pairKey(null, p.typeId))).map(p => p.typeId))]
      .filter(id => !items.value.some(i => i.typeId === id && i.tooth !== null && i.state === 'done' && !d.some(p => p.tooth === i.tooth && p.typeId === id)))
  })
  /** a mondott pozíció („hatos”) lehetséges fogai a meglévő jelzésekből */
  const posFlags = computed(() => reviewC.value.filter(f => f.key.startsWith('pre:pos:') && !s.value?.resolved[f.key]))
  /** a tételre vonatkozó kérdések (fog, kezelés) – a válaszig a tétel tisztázandó, díj és készlet nélkül */
  const pairAsks = computed<Ask[]>(() => {
    const x = s.value; if (!x || x.recordId) return []
    const out: Ask[] = []
    const surf = (n: number | null) => (n ? parsed.value.surfaces[n] || [] : parsed.value.orphanSurfaces)
    const pairsOn = (n: number) => doneAll.value.filter(i => i.tooth === n).map(i => i.key)
    pendingToothQs.value.forEach(q => out.push({ key: q.key, group: 'fog', title: `${q.what || 'Kezelés'} – melyik fog?`, heard: s.value!.dict.whisper || x.text, choices: toothCh([q.whisper, q.browser]), pick: 'tooth',
      hold: { typeIds: [...pendingToothTypes.value], surfaces: surf(q.heard) }, run: c => answerTooth(q.key, Number(c)) }))
    const un = unplaced.value, setT = (keys: string[], n: number) => { if (!validTooth(n)) return; x.askTooth = { ...(x.askTooth || {}), ...Object.fromEntries(keys.map(k => [k, n])) }; applyParse(); saveDraft() }
    if (un.length) {
      const pos = posFlags.value.flatMap(f => f.choices.map(c => Number(c.id)).filter(n => validTooth(n)))
      // v2.26b 5. pont 2.: a fog hiányzik – a nem értett rész a 32 fog kimondásaihoz hangzás szerint (bizonytalan: csak választható, nem kijelölt)
      const cand = [...gapTeeth(un.map(heardType).join(' | ')), ...un.flatMap(plannedTeeth), ...pos, ...x.planItems.map(p => p.tooth || 0).filter(Boolean), ...parsed.value.teeth]
      // v2.29 6. pont (B-164, B-168 általánosítva): a díjlista érvényességi adata szerint a felajánlott fogak az illők (bölcsességfog-eltávolításnál a nyolcasok);
      // a hallott, de nem illő fog („hallott: 36”) látszik, az oldal / állcsont szerint illő fog előjelölt
      const scope = un.map(id => toothScopeOf(db.value.types, id)).find(Boolean)
      const wl = itemParse.value.done.filter(p => p.tooth === null && un.includes(p.typeId) && p.heard)
      const wHeard = [...new Set(wl.map(p => p.heard).filter((n): n is number => !!n))], wHint = [...new Set(wl.map(p => p.hint).filter((n): n is number => !!n))]
      const sCand0 = scope ? [...wHint, ...scopeChoices(scope, cand)] : cand
      // v2.30b (2. pont 2.): 2–3 illő előjegyzett fog – ezek a válaszgombok (a teljes lista helyett)
      const nar = narrowTeeth(db.value.types, un, un.flatMap(plannedTeeth)), sCand1 = nar ? [...wHint.filter(n => nar.includes(n)), ...nar] : sCand0
      // B-171: „a másik oldalon is” – a túloldali azonos fog (előjelölve, ha egyetlen fogról szólt az előző rész) és szomszédai; az előző rész foga nem kínálat
      const ol = itemParse.value.done.filter(p => p.tooth === null && un.includes(p.typeId) && p.other)
      const oMir = [...new Set(ol.map(p => p.side).filter((n): n is number => !!n))], oOf = new Set(ol.flatMap(p => p.sideOf || []))
      const oNear = oMir.length ? oMir.flatMap(n => [n, n - 1, n + 1].filter(v => v % 10 >= 1 && v % 10 <= 8 && validTooth(v))) : [...oOf].map(mirrorTooth).filter(validTooth)
      const sCand = ol.length ? [...oNear, ...sCand1].filter(n => !oOf.has(n)) : sCand1
      const oSug = ol.length && oMir.length === 1 && !oOf.has(oMir[0]!) && (!scope || sCand.includes(oMir[0]!)) ? String(oMir[0]) : undefined
      const oHeard = ol.length ? rawClauses.value.find(c => OTHER_SIDE_RE.test(norm(c))) : undefined
      // B-173: a fog nélküli ideiglenes tömés több fogú kezelésben – a válaszgombok a kezelés fogai; életszerűségi szűkítés: a végleges tömést kapott
      // fogra nem életszerű, így ha egyetlen fog marad, az előre kijelölt (kérdés marad, magától nem kerül be)
      const tf = un.length > 0 && un.every(id => isTempFill(db.value.types.find(v => v.id === id))), tfAll = tf ? [...new Set(doneAll.value.map(i => i.tooth).filter((n): n is number => !!n))] : []
      const tfOk = tfAll.filter(n => !doneAll.value.some(i => i.tooth === n && db.value.types.find(v => v.id === i.typeId)?.statusAfter === 'tomott'))
      const tfSug = tf && tfAll.length > 1 && tfOk.length === 1 && !oSug ? String(tfOk[0]) : undefined
      // az egymás után, fog nélkül mondott műveletek egy kérdés („Gyökérkezelés, gyógyszeres betét – melyik fog?”)
      // v2.30 1. pont (B-169): a gyors gombok és a „Fog…” legördülő a kezeléshez illő fogakat kínálja (tejfog-kezelésnél a tejfogakat), a páciens kora szerinti
      // életszerűségi jelzés a kérdésnél szól; a választás megmarad, magától semmi nem kerül be (válasz nélkül „Tisztázandó”)
      const pt = db.value.patients.find(v => v.id === x.patientId), age = pt?.birth ? ageOn(pt.birth, x.date) : null
      const warn = scopeAgeWarn(scope, age, db.value.settings.primaryAgeLimit ?? 14)
      out.push({ key: 'fog?:' + un.join('+'), group: 'fog', title: `${un.map(tnm).join(', ')} – melyik fog?`, heard: (wHeard.length ? `hallott: ${wHeard.join(', ')} – ` : '') + (oHeard ? `${oHeard}${oOf.size ? ` (${[...oOf].join(', ')} túloldala)` : ''}` : [...new Set(un.map(heardType))].join(' … ')), choices: toothCh(scope === 'wisdom' ? [18, 28, 38, 48] : tfAll.length > 1 ? [...tfOk, ...tfAll, ...sCand] : sCand), ...(scope && wHint.length === 1 ? { suggested: String(wHint[0]) } : oSug ? { suggested: oSug } : tfSug ? { suggested: tfSug } : {}), pick: 'tooth',
        ...(scope ? { teeth: scopeTeeth(scope) } : {}), ...(warn ? { warn } : {}), hold: { typeIds: un, surfaces: surf(null), pairs: un.map(id => pairKey(null, id)) },
        run: c => { posFlags.value.forEach(f => { x.resolved[f.key] = c }); setT(un, Number(c)) } })
    }
    // v2.28 2. pont (eldöntött kérdés): a fokozat nélkül mondott bölcsességfog-eltávolításnál a fogszám mellett a fokozatra is rákérdez; válasz nélkül a tétel
    // „Tisztázandó” (díj és készlet nélkül) – a fog nélküli tételt a „melyik fog?” kérdés tartja vissza, így a kartonon egy tisztázandó sor lesz
    const wb = wiseBaseId()
    if (wb && !GRADE_SAID.test(parseText.value)) {
      const grades = db.value.types.filter(t => t.id === wb || t.variantOf === wb).map((t, k) => ({ id: t.id, label: `${['I.', 'II.', 'III.', 'IV.'][k]} fokozat` }))
      const ans = x.wiseGrade || {}
      itemParse.value.done.filter(p => p.typeId === wb && p.invalid === undefined && ans[String(p.tooth ?? 0)] === undefined).map(p => ({ tooth: p.tooth, key: pairKey(p.tooth, wb) })).filter(i => !x.rmPairs.includes(i.key)).forEach(i => out.push({ key: `fokozat?:${i.tooth ?? 0}`, group: 'kezeles', title: `${i.tooth ? i.tooth + ' – ' : ''}${tnm(wb)} – melyik fokozat?`, heard: heardType(wb), choices: grades,
        ...(i.tooth !== null ? { hold: { typeIds: [wb], tooth: i.tooth, pairs: [i.key], surfaces: surf(i.tooth) } } : {}),
        run: c => { if (!grades.some(g => g.id === c)) return; x.wiseGrade = { ...(x.wiseGrade || {}), [String(i.tooth ?? 0)]: c }; applyParse(); saveDraft() } }))
    }
    lifePairs.value.filter(n => !x.lifeOk?.[n.key]).forEach(n => {
      if (n.kind === 'fogszam' && n.ask === 'tooth' && n.tooth) { const ts = [...new Set(loosePairs.value.filter(p => p.invalid === n.tooth).map(p => p.typeId))]; out.push({ key: n.key, group: 'fog', title: `${ts.map(tnm).join(', ')} – melyik fog? (${n.tooth} nincs)`, heard: ts[0] ? heardType(ts[0]) : String(n.tooth), choices: [], pick: 'tooth', hold: { typeIds: ts, pairs: ts.map(t => pairKey(null, t)) }, run: c => answerLoose(n.tooth!, Number(c)) }) }
      else if ((n.kind === 'kor' || n.kind === 'hianyzo') && n.tooth) { const l = doneAll.value.filter(i => i.tooth === n.tooth && (n.kind === 'kor' || n.key.endsWith(':' + i.typeId))); out.push({ key: n.key, group: 'fog', title: n.kind === 'kor' ? `${n.text.split(' – ')[0]} – melyik fog?` : `${n.tooth}: a fogtérkép szerint hiányzik – melyik fog?`, heard: l[0] ? heardType(l[0].typeId) : String(n.tooth), choices: [{ id: 'ok', label: `${n.tooth} marad` }], pick: 'tooth', hold: { typeIds: l.map(i => i.typeId), pairs: l.map(i => i.key), surfaces: surf(n.tooth) }, run: c => { if (c === 'ok' || Number(c) === n.tooth) acceptLife(n.key, 'ok'); else swapTooth(n.tooth!, Number(c)) } }) }
      else if (n.kind === 'megerosites') { const key = n.key.replace('life:megerosit:', ''), ty = key.split(':')[1]!; out.push({ key: n.key, group: 'kezeles', title: `${n.tooth ? n.tooth + ' – ' : ''}${tnm(ty)}: ma történt?`, heard: heardType(ty), choices: [{ id: 'ok', label: 'Igen' }, { id: 'no', label: 'Nem' }], suggested: 'ok', hold: { typeIds: [ty], tooth: n.tooth ?? null, pairs: [key], surfaces: surf(n.tooth ?? null) }, run: c => { if (c === 'ok') acceptLife(n.key, 'ok'); else removeItem(key) } }) }
    })
    reviewC.value.filter(f => f.kind === 'chart' && !x.resolved[f.key]).forEach(f => { const n = Number(f.data?.tooth), ty = String(f.data?.typeId); out.push({ key: f.key, group: 'fog', title: `${tnm(ty)} a ${n}-on? A fogtérkép szerint ${/fogtérképen (\S+)/.exec(f.title)?.[1] || 'eltér'}`, heard: heardType(ty), choices: f.choices.map((c, k) => ({ id: c.id, label: k ? c.id : `${c.id} marad` })), pick: 'tooth', hold: { typeIds: [ty], pairs: [pairKey(n, ty)], surfaces: surf(n) }, run: c => resolveFlag(f, c) }) })
    sideConflicts.value.forEach(c => { const m = /(jobb|bal)/.exec(c.said)?.[1], j = /(felső|alsó)/.exec(c.said)?.[1], ex = c.expected.split(' '), q = (m || ex[0]) === 'jobb' ? ((j || ex[1]) === 'felső' ? 1 : 4) : (j || ex[1]) === 'felső' ? 2 : 3, alt = q * 10 + (c.n % 10), l = doneAll.value.filter(i => i.tooth === c.n)
      out.push({ key: 'oldal:' + c.key, group: 'fog', title: `„${c.said}” vagy ${c.n} – melyik fog?`, heard: heardWord(norm(c.said)), choices: toothCh([c.n, ...(validTooth(alt) ? [alt] : [])]), pick: 'tooth', hold: { typeIds: l.map(i => i.typeId), pairs: pairsOn(c.n), surfaces: surf(c.n) }, run: v => { confirmConflict(c.key); if (Number(v) !== c.n) swapTooth(c.n, Number(v)) } }) })
    macroQuestions.value.forEach(f => { const h = macroHits.value.find(v => v.key === f.data?.hit); if (!h) return
      if (f.data?.ask === 'tooth') out.push({ key: f.key, group: 'fog', title: `${h.name} – melyik fog?`, heard: h.name, choices: toothCh([...x.planItems.map(p => p.tooth || 0).filter(Boolean), ...parsed.value.teeth]), pick: 'tooth', hold: { typeIds: h.lines.filter((l, i) => l.kind === 'type' && !l.missing && !lineOmitted(h, i) && isBound(l.id)).map(l => l.id) }, run: c => setMacroTooth(h.key, Number(c)) })
      else out.push({ key: f.key, group: 'kezeles', title: f.title, heard: h.name, choices: f.choices.map(c => ({ id: c.id, label: c.label })), run: c => setMacroOmit(h.key, Number(c)) }) })
    pipe.value.flags.filter(f => f.kind === 'ambig' && !x.resolved[f.key]).forEach(f => out.push({ key: f.key, group: 'kezeles', title: `„${f.data?.word}” – foghúzás?`, heard: heardWord(String(f.data?.word)), choices: f.choices.map(c => ({ id: c.id, label: c.id === 'nincs' ? 'Nem' : c.label })), hold: { typeIds: ['huzas'], tooth: parsed.value.teeth.length === 1 ? parsed.value.teeth[0]! : null }, run: c => resolveFlag(f, c) }))
    return out
  })
  /** a szó-egyeztetés kérdése csak akkor kérdés, ha a kifejezés kezelést, anyagot vagy fogat jelent */
  function simGroup(f: DictFlag): AskQ['group'] | null {
    const w = [String(f.choices[0]?.id || '')]
    if (/^(?:jobb|bal|felso|also|egyes|kettes|harmas|negyes|otos|hatos|hetes|nyolcas)/.test(w[0]!)) return 'fog'
    const part = (l: string[] | undefined) => (l || []).some(k => k.split(' ').some(p => p.length >= 4 && w[0]!.startsWith(p.replace(/\*$/, ''))))
    return opAt(w, 0, vocab.value) || part(vocab.value.ops) ? 'kezeles' : matAt(w, 0, vocab.value) || part(vocab.value.mats) ? 'anyag' : null
  }
  /** anyagnál a törzsadatbeli név („Ionoseal”), nem a belső kulcsszó */
  const simLabel = (id: string, label: string, g: AskQ['group']) => { const it = g === 'anyag' ? db.value.items.filter(i => (i.kw || []).some(k => !k.trim().includes(' ') && id.startsWith(norm(k).replace(/\*$/, '')))) : []; return it.length === 1 ? inm(it[0]!.id) : label.replace(/\?$/, '') }
  /* v2.26b 5. pont 2.: hiányzó adat szerinti hangzásos keresés – a foga megvan, a kezelése / anyaga nincs: a szakasz nem értett szavai a kezelésekhez,
   * illetve az anyagokhoz; a találat kérdés (kijelölt válasz nélkül), magától semmi nem kerül be, és nem lesz belőle szótári szabály */
  const gapWords = (c: string) => { const i = clauseInfo(c); return i.unknown.filter(w => w.length >= 5 && !STOP_W.has(w) && !TOOTHY.test(w) && !NOISE.test(w) && !i.flags.some(f => norm(f).includes(w))) }
  const gapAsks = computed<Ask[]>(() => {
    const x = s.value; if (!x || x.recordId || x.mode !== 'treat') return []
    const out: Ask[] = [], seen = new Set<string>()
    rawClauses.value.forEach(c => {
      const i = clauseInfo(c), unk = gapWords(c); if (!unk.length) return
      const txt = unk.join(' '), tooth = i.teeth.length === 1 ? i.teeth[0]! : null
      if (i.teeth.length && !i.types.length) {
        const ops = gapOps(txt, db.value.types).filter(id => !doneAll.value.some(d => d.typeId === id && (d.tooth === tooth || !tooth)))
        const key = `hez:op:${unk[0]}`
        if (ops.length && !seen.has(key) && !x.resolved[key]) { seen.add(key); out.push({ key, group: 'kezeles', title: `„${unk[0]}”${tooth ? ` a ${tooth}-on` : ''} – ${tnm(ops[0]!)}?`, heard: around(c, w => unk.includes(w)), choices: [...ops.map(id => ({ id, label: tnm(id) })), { id: '__none', label: 'Egyik sem' }], hold: { typeIds: [ops[0]!], tooth },
          run: v => { x.resolved[key] = v; if (v !== '__none') addItemRaw(tooth, v); applyParse() } }) }
        if (ops.length) return
      }
      // a szakasz műveletének nevéhez tartozó szó („kopozmt tömés”) nem anyag
      if (!i.facts || (i.types.length && gapOps(txt, db.value.types.filter(t => i.types.includes(t.id))).length)) return
      const its = gapItems(txt, db.value.items).filter(id => !rows.value.some(r => r.id === id) && !i.mats.includes(id)), key = `hez:mat:${unk[0]}`
      if (its.length && !seen.has(key) && !x.resolved[key]) { seen.add(key); const q = gapQty(c); out.push({ key, group: 'anyag', title: `„${unk[0]}” = ${inm(its[0]!)}?`, heard: around(c, w => unk.includes(w)), choices: [...its.map(id => ({ id, label: inm(id) })), { id: '__none', label: 'Egyik sem' }], hold: { item: its[0]!, qty: q },
        run: v => { x.resolved[key] = v; if (v !== '__none') { addMaterial(v, false); setQty(v, q) } } }) }
    })
    return out
  })
  /* v2.26b 5. pont 4.: az AI javaslata a nem értett szakaszra – csak az orvos koppintására kerül be, ugyanabban a kérdésblokkban, AI-jelöléssel */
  const aiGapAsks = computed<Ask[]>(() => {
    const x = s.value; if (!x || x.recordId || x.ai?.state !== 'done' || !x.ai.gaps?.length) return []
    return x.ai.gaps.map((h, k) => ({ h, key: `aihez:${k}:${h.typeId || h.item}` })).filter(({ key }) => !x.resolved[key]).map(({ h, key }) => ({ key, group: h.typeId ? 'kezeles' as const : 'anyag' as const, ai: true,
      title: `AI-javaslat: ${h.typeId ? `${h.tooth ? h.tooth + ' – ' : ''}${tnm(h.typeId)}` : `${inm(h.item!)} ${String(h.qty ?? 1).replace('.', ',')} ${db.value.items.find(i => i.id === h.item)?.unit || ''}`.trim()}?`, heard: h.gap,
      choices: [{ id: 'ai', label: 'Igen (AI)' }, { id: '__none', label: 'Nem' }],
      run: (v: string) => { x.resolved[key] = v; dictStore().addLog({ source: 'auto', kind: 'ai-hezag', raw: x.dict.live || x.text, interpreted: h.gap, final: `„${h.gap}” → ${v === 'ai' ? (h.typeId ? tnm(h.typeId) : inm(h.item!)) + ' (AI-javaslat elfogadva)' : 'elvetve'}`, recognizer: x.dict.recognizer, ai: { on: true, agree: v === 'ai', picked: v === 'ai' ? 'ai' : 'szabaly' } })
        if (v !== 'ai') return
        if (h.typeId) { addItemRaw(h.tooth ?? null, h.typeId); applyParse() } else if (h.item) { addMaterial(h.item, false); setQty(h.item, h.qty ?? 1) } } }))
  })
  const asks = computed<Ask[]>(() => {
    const x = s.value; if (!x || x.recordId || x.mode !== 'treat') return []
    const out: Ask[] = [...pairAsks.value], setT = (k: string, n: number) => { if (!validTooth(n)) return; x.askTooth = { ...(x.askTooth || {}), [k]: n }; applyParse(); saveDraft() }
    // B-133: a következő alkalomra fog nélkül mondott, foghoz kötött művelet
    // B-168: a javasolt bölcsességfog-eltávolítás kimondott nem nyolcas fogon szintén kérdés (a hallott fogszámmal, előjelöléssel)
    ;[...new Set(itemParse.value.suggested.filter(p => p.tooth === null && isBound(p.typeId) && !x.rmSug.includes(pairKey(null, p.typeId))).map(p => p.typeId))].forEach(id => { const w = itemParse.value.suggested.find(p => p.tooth === null && p.typeId === id && p.heard), sc = toothScopeOf(db.value.types, id), eights = sc === 'wisdom' && !plannedTeeth(id).length
      out.push({ key: 'kov?:' + id, group: 'fog', title: `Következő: ${tnm(id)} – melyik fog?`, heard: (w ? `hallott: ${w.heard} – ` : '') + heardType(id), choices: toothCh(eights ? [18, 28, 38, 48] : sc ? [...(w?.hint ? [w.hint] : []), ...scopeChoices(sc, plannedTeeth(id))] : plannedTeeth(id)), ...(sc && w?.hint ? { suggested: String(w.hint) } : {}), pick: 'tooth', hold: { typeIds: [id], next: true }, run: c => setT('next:' + id, Number(c)) }) })
    planAsks.value.forEach(a => out.push({ key: 'terv:' + a.key, group: 'fog', title: `A tervezett ${tnm(a.typeId).toLowerCase()} melyik fog?`, heard: heardType(a.typeId), choices: [...toothCh(a.cands), { id: '0', label: 'Egyik sem' }], run: c => answerPlanAsk(a.key, Number(c)) }))
    const open = (f: DictFlag) => !x.resolved[f.key] && !manuallyFixed(f)
    // a művelet / fog félrehallott szava: ha a „melyik fog?” kérdés úgyis szól, nem külön kérdés
    flags.value.filter(f => f.kind === 'similar' && open(f)).forEach(f => { const g = simGroup(f); if (!g || (g === 'fog' && unplaced.value.length)) return
      // az anyag a mondatrészben úgyis megvan („egy appulla artikain”)
      if (g === 'anyag') { const c = rawClauses.value.find(v => norm(v).includes(f.key.slice(4))), gr = (id: string) => db.value.items.find(i => i.id === id)?.group, w = f.choices[0]!.id; if (c && clauseInfo(c).mats.some(m => db.value.items.some(i => gr(m) === i.group && (i.kw || []).some(k => norm(k).split(' ').some(p => p.length >= 5 && w.startsWith(p.replace(/\*$/, ''))))))) return }
      out.push({ key: f.key, group: g, title: `„${f.data?.word || f.key.slice(4)}” = ${simLabel(f.choices[0]!.id, f.choices[0]!.label, g)}?`, heard: heardWord(f.key.slice(4)), choices: [...f.choices.filter(c => c.id !== '__none').map(c => ({ id: c.id, label: simLabel(c.id, c.label, g) })), { id: '__none', label: 'Egyik sem' }], ...(g === 'fog' ? {} : { suggested: f.choices[0]!.id }), ...(g === 'anyag' ? { hold: { name: f.key.slice(4) } } : { hold: { typeIds: db.value.types.filter(t => !t.off && !t.variantOf && (t.kw || []).some(k => f.choices[0]!.id.startsWith(norm(k).replace(/\*$/, '')))).slice(0, 1).map(t => t.id), tooth: parsed.value.teeth.length === 1 ? parsed.value.teeth[0]! : null } }), run: c => resolveFlag(f, c) }) })
    aiItemFlags.value.filter(open).forEach(f => out.push({ key: f.key, group: 'kezeles', title: f.data?.swap ? f.title : `${f.title.replace(/^(AI|Szabály) szerint: /, '')}?`, heard: f.data?.typeId ? heardType(String(f.data.typeId)) : '', choices: f.data?.swap ? f.choices.map(c => ({ id: c.id, label: c.label + (c.id === 'ai' ? ' (AI)' : '') })) : f.data?.add ? [{ id: 'rule', label: 'Nem' }, { id: 'ai', label: 'Igen (AI)' }] : [{ id: 'rule', label: 'Igen' }, { id: 'ai', label: 'Nem (AI)' }], suggested: 'rule', run: c => resolveFlag(f, c) }))
    macroConflicts.value.filter(c => c.ask).forEach(c => out.push({ key: c.key, group: 'kezeles', title: `„${c.phrase}” – rövidítés vagy egy tétel?`, heard: c.phrase, choices: [{ id: 'macro', label: `${c.macroName} (${c.count} tétel)` }, { id: 'item', label: c.itemLabel }], suggested: 'macro', run: v => setMacroSource(c, v as 'macro' | 'item') }))
    ambOpen.value.forEach(q => out.push({ key: q.key, group: 'anyag', title: `„${q.phrase}” – melyik?`, heard: heardWord(q.words[0] || q.phrase), choices: q.cands.map(c => ({ id: c.id, label: c.label })), suggested: q.winner, hold: { item: q.item, qty: rows.value.find(r => r.id === q.item)?.qty ?? q.n }, run: c => answerAmb(q.key, c as CandId) }))
    // B-170: új anyagnál nincs előre kijelölt válasz – a „Rendben” nem vesz fel anyagot, a tétel „Tisztázandó” marad
    flags.value.filter(f => f.kind === 'material' && open(f)).forEach(f => out.push({ key: f.key, group: 'anyag', title: `Új anyag: ${f.data?.name}`, heard: heardWord(String(f.data?.heard || '')), choices: [...gapItems(String(f.data?.heard || f.data?.name || ''), db.value.items).map(id => ({ id: 'item:' + id, label: inm(id) + '?' })), ...f.choices.map(c => ({ id: c.id, label: c.label }))], pick: 'item', name: String(f.data?.name || ''), hold: { name: String(f.data?.name || ''), qty: 1, ...(f.data?.next ? { next: true } : {}) }, run: c => resolveFlag(f, c) }))
    lifeOpen.value.filter(n => n.kind === 'mennyiseg' && n.item).forEach(n => { const r = rows.value.find(v => v.id === n.item), u = db.value.items.find(i => i.id === n.item)?.unit || ''; out.push({ key: n.key, group: 'anyag', title: `${inm(n.item!)}: ${String(r?.qty ?? '').replace('.', ',')} ${u}? (szokásos: legfeljebb ${n.fix?.qty})`, heard: heardWord(''), choices: [{ id: 'ok', label: `${String(r?.qty ?? '').replace('.', ',')} ${u}` }, { id: 'fix', label: `${n.fix?.qty} ${u}` }], hold: { item: n.item!, qty: r?.qty || 1 }, run: c => { acceptLife(n.key, c as 'ok' | 'fix'); if (c === 'ok') confirmRow(n.item!) } }) })
    ;[...reviewC.value.filter(f => (f.kind === 'qty' || f.kind === 'life') && !f.info), ...aiMatFlags.value].filter(open).forEach(f => out.push({ key: f.key, group: 'anyag', title: f.title, heard: '', choices: f.choices.map(c => ({ id: c.id, label: c.label })), suggested: f.kind === 'ai' ? 'rule' : f.suggested, ...(f.kind === 'ai' ? {} : { hold: { item: String(f.data?.item || ''), qty: rows.value.find(r => r.id === f.data?.item)?.qty || 1 } }), run: c => resolveFlag(f, c) }))
    shadeAsks.value.forEach(q => out.push({ key: 'szin:' + q.key, group: 'anyag', title: `${q.shade} fogszín – melyik fog?`, heard: q.shade, choices: [...toothCh(q.cands), { id: '0', label: 'Egyik sem' }], run: c => answerShadeAsk(q.key, Number(c)) }))
    // hangzás alapján csak valószínűsített anyagnév
    const life = new Set(lifeOpen.value.map(n => n.item))
    rows.value.filter(r => rowAsk.value.has(r.id) && !r.rmWarn && !life.has(r.id)).forEach(r => { const w = (pipe.value.sound || []).find(v => (db.value.items.find(i => i.id === r.id)?.kw || []).some(k => norm(v.to).startsWith(norm(k).replace(/\*.*$/, '')))); out.push({ key: 'hang:' + r.id, group: 'anyag', title: `„${w?.from || inm(r.id)}” = ${inm(r.id)}`, heard: w ? heardWord(w.from) : '', choices: [{ id: 'ok', label: 'Igen' }, { id: 'no', label: 'Nem' }], suggested: 'ok', hold: { item: r.id, qty: r.qty }, run: c => { confirmRow(r.id); if (c === 'no') setChecked(r.id, false) } }) })
    out.push(...gapAsks.value, ...aiGapAsks.value)
    flags.value.filter(f => f.kind === 'learn' && !x.resolved[f.key] && simGroup({ ...f, choices: [{ id: norm(String(f.choices.find(c => c.id === 'to')?.label || '')).replace(/[^a-z ]/g, '').trim(), label: '' }] })).forEach(f => out.push({ key: f.key, group: 'anyag', title: f.title.replace('Korábbi javításod alapján: ', ''), heard: '', choices: f.choices.map(c => ({ id: c.id, label: c.label })), suggested: 'to', run: c => resolveFlag(f, c) }))
    return out
  })
  /** a nem értett részek: a kérdésben már szereplő és a szabad közlésként (összefoglalóban) megőrzött mondatok nélkül */
  const PURPOSE = /^(?:(?:le)?fedes|(?:ala)?beleles|alabeleles|ragasztas|rogzites|cementezes|(?:le)?zaras|feltoltes|impregnalas|mindket|mindharom|mindegyik)(?:nek|re|hez|kent|to|tot|ton|tore|en|re)?$/
  const NOISE = /^(?:mindket|mindharom|mindegyik|pos[zs]*terior|anterior|kovetkez|kapott|fogszin|gyoker|cser|csatorn|feltagit|kitagit|rendben|keszult|ugyanugy|ugyanez|fole|ala$|reszben|ketten|feltolt|lezar|elokesz|felhasznal|elvegez)/
  const TOOTHY = /^(?:fog|tejfog|jobb|bal|felso|also|fent|fenn|lent|lenn|fonn|font|felul|alul|oldal|romai|mezi|mesi|diszt|dist|okklu|occlu|inciz|vesz?t|bukk|bucc|labial|lingv|lingu|palat|nyaki|rago|felszin|szin|vegleges|ideiglenes|tizen|huszon|harminc|negyven|otven|hatvan|hetven|nyolcvan)/
  const matWord = (w: string) => db.value.items.some(i => (i.kw || []).some(k => norm(k).split(' ').some(v => { const b = v.replace(/\*$/, ''); return b.length >= 3 && (v.endsWith('*') ? w.startsWith(b) : w === b || w.startsWith(b) && w.length - b.length <= 3) })))
  const statusWord = (n: string) => db.value.settings.statusDict.some(d => d.kw.some(k => { const b = norm(k).replace(/\*$/, ''); return new RegExp(`(?<![a-z])${b}`).test(n) }))
  const notUnderstood = computed<string[]>(() => {
    const x = s.value; if (!x || x.recordId || x.mode !== 'treat' || !x.text.trim()) return []
    const out: string[] = [], qs = asks.value, free = [...pipe.value.complaints, ...pipe.value.advice, ...freeStmts.value.filter(f => !f.doubtful).map(f => f.text), ...infoLines.value.map(i => i.text), ...(pipe.value.commands || [])].map(norm)
    const inQ = (w: string) => qs.some(q => norm(`${q.title} ${q.heard}`).replace(/[^a-z0-9 ]/g, '').includes(w))
    const add = (t: string) => { const k = norm(t); if (k.replace(/[^a-z0-9]/g, '').length > 2 && !out.some(v => norm(v) === k)) out.push(t) }
    const verb = (w: string) => /(?:tt|tt(?:am|em|om|uk|unk|ak|ek|a|e)|t(?:am|em|om|uk|unk)|juk|jak|ni|va|ve)$/.test(w)
    // B-161: a tasakmérés mondatai (tasak, szondázás, „bukkális: 4 3 4”) – a hálóval (v227 PERIO_RE) egyezően – nem „nem értett” részek
    const perioSents = (pipe.value.cleaned || '').split(/[.!?;\n]+(?!\d)/).map(norm).filter(v => PERIO_RE.test(v))
    // B-163: a bölcsességfog-eltávolítás a fokozatból lesz tétel (az alapszótár a „bölcsességfog” szót „nyolcas”-ra írja) – a mondatrész így önmagában üresnek látszik
    const wise = db.value.types.find(t => (t.kw || []).includes('bolcsessegfog*'))?.id
    const isWise = (id: string) => !!wise && (id === wise || db.value.types.find(t => t.id === id)?.variantOf === wise)
    const wiseDone = new Set(doneAll.value.map(i => i.typeId).filter(isWise))
    const WISE_WORD = /^(?:bolcsesseg|nyolcas)/, WISE_PART = /^(?:bolcsesseg|nyolcas|retinalt|retineal|eltavolit|kivetel|kihuzas|sebeszi|mutet|fog|fokozat|elso|masod|harmad|harmas|kettes|egyes|jobb|lent|fent|also|felso|alul|felul|balra|oldal)/
    /** azok a mondatrészek (rawClauses sorszám), amelyek mondatában a kimondott fokozat adta az elvégzett tételt */
    const wiseSent = new Set<number>()
    let ci = 0
    ;cleanedText().split(/[.!?;\n]+(?!\d)/).forEach(sent => {
      const cl = sent.split(/,+(?!\d)/).map(c => c.trim()).filter(Boolean)
      const hit = cl.some(c => clauseInfo(c).types.some(id => wiseDone.has(id)))
      cl.forEach(() => { if (hit) wiseSent.add(ci); ci++ })
    })
    // B-175: a külön mondott ideiglenes zárás a gyökérkezelés díj nélküli lépéseként látszik – nem „nem értett” rész
    const closeNoted = rootStepLines(parseText.value, db.value, itemParse.value.tempFree).some(r => r.steps.includes('ideiglenes zárás'))
    rawClauses.value.forEach((c0, idx) => {
      // B-154: a felismert BNO-diagnózis nem „nem értett” rész
      const c = maskBno(c0).trim(); if (!c) return
      const n = norm(c)
      if (closeNoted && closeOnly(n)) return
      // B-177: az eltávolított / kiesett ideiglenes zárás az összefoglaló megjegyzés-sorában látszik
      if (goneOnly(n)) return
      // B-161: a javító szó („bocs”, „nem, bocs”, „javítom”) és a paro-mérés mondatrésze nem „nem értett” rész
      if (CORR_RE.test(n.replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim()) || perioSents.some(v => v.includes(n))) return
      // B-161: a fogállapot-mondat („37 szuvas”, „18 hiányzik”) a fogállapot-változások közé kerül – nem „nem értett” rész
      if (statusWord(n) && !clauseInfo(c).unknown.length) {
        const tk = tokenize(n), cand = [...findTeeth(tk).map(m => m.n), ...tk.map(t => (/^\d\d$/.test(t) ? Number(t) : cardinalTooth(t))).filter((v): v is number => !!v && isFdi(v))]
        if (cand.some(v => dictStatus.value[v]?.length)) return
      }
      // B-163: a tételt adó „bölcsességfog eltávolítása” mondatrész nem „nem értett” (ha mást is mond, az továbbra is jelez); B-172: az oldal / állcsont szava sem
      const own = n.split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !/\d/.test(w) && !STOP_W.has(w))
      if (wiseSent.has(idx) && !NEG_RE.test(n) && own.some(w => WISE_WORD.test(w)) && own.every(w => WISE_PART.test(w) || /^\d*(?:ason|esen|oson)$/.test(w))) return
      // B-171: a „másik oldalon is” mondatrész a „melyik fog?” kérdésben látszik – nem „nem értett”
      if (OTHER_SIDE_RE.test(n) && [...itemParse.value.done, ...itemParse.value.suggested].some(p => p.other) && !clauseInfo(c).unknown.length) return
      // B-172: a bölcsességfog-eltávolítás után, külön mondatrészben mondott oldal / állcsont („…, bal felső.”) a tétel fogát adta – nem „nem értett”
      if (/^(?:(?:bal|jobb|balra|jobbra|also|felso|alul|felul|lent|fent)\s*)+$/.test(n.replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim()) && [...itemParse.value.done, ...itemParse.value.suggested].some(p => isWise(p.typeId) && p.tooth !== null && p.tooth % 10 === 8)) return
      const sh = /(?<![a-z0-9])[a-d][1-4]/.test(n) && !clinicalWords(n, vocab.value)
      if (!sh && free.some(f => f.includes(n))) return
      const i = clauseInfo(c), known = new Set((pipe.value.steps || []).filter(v => v.kind === 'pick' || v.kind === 'personal').map(v => norm(v.from)))
      // „korona <nem értett szó>”: a korona mellett más művelet hangozhatott el (eltávolítás, rögzítés) – legalább látszik
      const kw = n.split(/[^a-z0-9]+/), k = kw.findIndex(w => /^koron/.test(w)), nx = kw[k + 1] || ''
      if (k >= 0 && i.types.includes('korona') && nx.length >= 5 && !STOP_W.has(nx) && !matWord(nx) && !TOOTHY.test(nx) && !opAt(kw, k + 1, vocab.value) && !/^(?:elokesz|lenyomat|csiszol|preparal)/.test(nx)) { add(around(c, w => w === nx)); return }
      // a teljesen értelmezett szakasz nem kerül ide: a célhatározó („fedésnek”) és a „mindkettő” önmagában nem hiányzó adat
      const unk = i.unknown.filter(w => !(i.facts && PURPOSE.test(w)) && !known.has(w) && !NOISE.test(w) && !verb(w) && !inQ(w))
      if (unk.length) { const l = new Set(unk); add(around(c, w => l.has(w) || unk.some(u => w.startsWith(u)))); return }
      // művelet nélküli szövegrész: a sem fognak, sem felszínnek, sem anyagnak nem megfelelő szó („barázdazácás savazó gél”, „32-es fog zárt kürtt”)
      // B-163: a fogszám ragja („48-ason”) nem külön szó
      const odd = i.types.length ? [] : n.replace(/(\d)-[a-z]+/g, '$1').split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !/\d/.test(w) && !STOP_W.has(w) && !verb(w) && !NOISE.test(w) && !TOOTHY.test(w) && !matWord(w) && !ordinalOf(w) && !cardPos(w) && !cardinalTooth(w) && numVal(w) === null && !inQ(w) && !i.flags.some(f => f.includes(w)))
      if (odd.length && !statusWord(n)) { add(around(c, w => odd.includes(w))); return }
      const words = n.split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !STOP_W.has(w) && !verb(w) && !NOISE.test(w))
      if (!i.facts && words.length && !i.flags.some(inQ) && !words.every(inQ)) add(around(c, w => words.includes(w)))
    })
    // a művelet nélkül maradt pozíció („hatos”)
    // B-163: az alapszótári csere maradványa („bölcsességfog” → „nyolcas”) nem jelez, ha a bölcsességfog tétele fogszámmal megvan
    // v2.28 2. pont 3.: a csere maradványa akkor sem jelez, ha a bölcsességfog-tétel más (kimondott) fogon van, fog nélküli (kérdésben), vagy javasolt
    const wiseRest = (w: string) => w === 'nyolcas' && !norm(pipe.value.cleaned || '').includes('nyolcas') && [...itemParse.value.done, ...itemParse.value.suggested].some(i => isWise(i.typeId))
    if (!unplaced.value.length) posFlags.value.forEach(f => { const w = f.key.split(':')[2]!; if (wiseRest(w)) return; if (!out.some(v => norm(v).includes(w))) add(heardWord(w)) })
    pipe.value.contentRemoved.forEach(add)
    return out
  })
  /* ---------- v2.27 2. pont: biztonsági háló – a kimondott fogszám (és anyag), amiből semmi nem lett, a „Nem értettem” sorok közé kerül ----------
   * Csak mutatás (semmi nem kerül be magától); a mondatbontás a meglévő (kezelés / státusz / paro) besorolás szerint. */
  /** 2. alpont (anyag kezelés nélkül): a mérés szerint marad (a fejlesztési készleten a felesleges kérdés ≤ +0,1 / diktálás); a mérce --halo-anyag-nelkul kapcsolója kikapcsolja (összevetéshez) */
  const NET_MATS = () => (globalThis as { __molioNetMats?: boolean }).__molioNetMats !== false
  const netLines = computed<string[]>(() => netInfer.value.lines)
  const netInfer = computed<{ lines: string[]; marks: InferMark[] }>(() => {
    const x = s.value; if (!x || x.recordId || x.mode !== 'treat' || !x.text.trim()) return { lines: [], marks: [] }
    const r = routeDictation(dropViewCmds(x.text), routeCtx(), { perioOn: perioOn(db.value) })
    const pe = usePerioStore(), perioT = pe.patientId === x.patientId ? Object.entries(pe.state.teeth || {}).filter(([, t]) => t.pd?.some(v => v !== null)).map(([n]) => Number(n)) : []
    const cov = new Set<number>([...items.value.map(i => i.tooth), ...suggestList.value.map(g => g.tooth), ...statusChanges.value.filter(c => !c.rest).map(c => c.tooth), ...perioT, ...shadeAsks.value.flatMap(q => q.cands), ...pendingToothQs.value.flatMap(q => [q.heard, q.alt, q.whisper, q.browser])].filter((n): n is number => !!n))
    // a kérdésben, illetve az összefoglalóban (diagnózis, szabad közlés: „16: régi tömés eltávolítva”) már szereplő fog nem jelez
    const said = [...asks.value.map(q => `${q.title} ${q.heard || ''}`), ...summaryLines.value.map(l => l.text)].join(' ')
    diagHits.value.forEach(d => { if (d.tooth) cov.add(d.tooth) })
    // B-168: a bölcsességfog „melyik fog?” kérdésében szereplő hallott fog és az előjelölt nyolcas („Bal felső hatos bölcsességfog” – 26, 28) nem jelez
    ;[...itemParse.value.done, ...itemParse.value.suggested].forEach(p => { if (p.tooth === null && p.heard) { cov.add(p.heard); if (p.hint) cov.add(p.hint) } })
    const placeT = new Set(items.value.filter(i => i.tooth === null).map(i => i.typeId))
    const lines = safetyNet(r.segs, { teethOf: c => clauseInfo(c).teeth, matsOf: c => clauseInfo(c).mats, covered: n => cov.has(n) || new RegExp(`(?<!\\d)${n}(?!\\d)`).test(said), noItem: !items.value.length && !suggestList.value.length, mats: NET_MATS(), placeOnly: t => clauseInfo(t).types.some(id => placeT.has(id)) })
    // v2.30b (eldöntött kérdés, A változat): az „Anyag tétel nélkül” sor anyaga a kezelés egyetlen illő tételéhez kerül („következtetve”, visszavonható);
    // ha több tétel jöhet szóba, vagy egy sem, a sor marad
    const cands = [...new Set([...itemParse.value.done.map(p => p.typeId), ...items.value.map(i => i.typeId)])]
    const marks: InferMark[] = [], keep = lines.filter(l => {
      if (l.kind !== 'anyag') return true
      const mats = [...new Set(clauseInfo(l.text).mats)], tg = matTargets(db.value.types, cands, mats)
      const key = 'anyag:' + mats.join('+') + '>' + (tg[0] || '')
      if (tg.length !== 1 || x.inferOff?.[key]) return true
      marks.push({ key, kind: 'anyag', src: 'kezelés tétele', label: `${mats.map(inm).join(', ')} → ${tnm(tg[0]!)}`, pairs: [] })
      return false
    })
    return { lines: keep.map(netLineText), marks }
  })
  /** a kérdésblokk: „N tétel rögzítve”, legfeljebb 3 kérdés, a később tisztázandók, és a nem értett / csak mutatott sorok */
  const askBlock = computed(() => {
    const x = s.value, r = rankAsks(asks.value, x?.askN || 0, x?.askLater || {})
    // csak tájékoztatás: ami a kartont, a díjat és a készletet nem érinti
    const notes = x && !x.recordId ? [...pendingFlags.value.filter(f => f.info && f.kind !== 'prebooked').map(f => f.title), ...lifeOpen.value.filter(n => n.kind === 'felszin' || (n.kind === 'fogszam' && n.ask !== 'tooth')).map(n => n.text)] : []
    // v2.27 2. pont: a háló sora a mondatot mutatja – a benne foglalt, már kiírt nem értett rész nem ismétlődik
    const net = netLines.value, inNet = (t: string) => net.some(l => norm(l).includes(norm(t)))
    return { done: doneItems.value.length, questions: r.ask as Ask[], rest: r.rest as Ask[], notUnderstood: [...net, ...notUnderstood.value.filter(t => !inNet(t)), ...notes] }
  })
  function answerAsk(key: string, choice: string) {
    const x = s.value, q = asks.value.find(v => v.key === key); if (!x || !q || !choice) return
    x.askN = (x.askN || 0) + 1
    if (x.askLater?.[key]) { const l = { ...x.askLater }; delete l[key]; x.askLater = l }
    // v2.30b (2. pont 4.): a válasz tanul – ugyanarra a helyzetre (kérdéstípus + hallott alak) két egyező válasz után legközelebb nem kérdez
    if (learnable(key) && q.heard) {
      const d = dictStore(), label = q.choices.find(c => c.id === choice)?.label || choice
      const r = learnAnswer(d.s.answers, qtypeOf(key), q.heard, choice, label, undefined, 'demo')
      if (r) d.s.learnQueue.push({ kind: 'answer', data: { key: r.key, qtype: r.qtype, heard: r.heard, answer: r.answer, label: r.label, count: r.count, stage: r.stage, at: new Date().toISOString() } })
    }
    q.run(choice); saveDraft()
  }
  /** „Rendben”: az előre kijelölt válaszok elfogadása egy koppintással; aminél nincs kijelölt válasz, tisztázandó marad */
  function acceptAsks() {
    const x = s.value; if (!x) return
    const l = askBlock.value.questions.slice()
    l.forEach(q => { if (q.suggested !== undefined) answerAsk(q.key, q.suggested); else x.askLater = { ...(x.askLater || {}), [q.key]: true } })
  }
  /** egy tisztázandónak hagyott kérdés újra elő */
  function askAgain(key: string) { const x = s.value; if (!x) return; const l = { ...(x.askLater || {}) }; delete l[key]; x.askLater = l; x.askN = Math.max(0, Math.min(x.askN || 0, 2)) }
  /** a mentéskor megmaradó tisztázandó tételek; az érintett anyagok levonása is vár */
  const clarifyNow = computed(() => asks.value.map(toClarify).filter((c): c is NonNullable<typeof c> => !!c && !!(c.typeIds.length || c.item || c.name)))
  const heldMats = computed(() => new Set(asks.value.flatMap(q => (q.hold?.item ? [q.hold.item] : []))))
  function flagLog(f: DictFlag, choice: string, auto = false) {
    const x = s.value; if (!x) return
    const d = dictStore(), c = f.choices.find(v => v.id === choice)
    const ai = f.kind === 'ai' ? { on: true, agree: false, picked: (choice === 'ai' ? 'ai' : 'szabaly') as 'ai' | 'szabaly' } : d.s.prefs.ai ? { on: true, agree: true } : undefined
    let pattern: string | undefined, outcome: string | undefined
    if (f.kind === 'similar') { pattern = 'sim:' + (f.data?.word as string); outcome = choice === '__none' ? undefined : choice }
    else if (f.kind === 'qty' && f.data?.pattern) { pattern = f.data.pattern as string; outcome = choice === String(f.data.qty) ? 'szam' : 'tizedes' }
    else if (f.kind === 'ambig') { pattern = 'amb:' + (f.data?.word as string); outcome = choice }
    d.addLog({ source: 'auto', kind: f.kind, pattern, outcome, raw: x.dict.live || x.text, interpreted: pipe.value.text, final: `${f.title} → ${c?.label || choice}${auto ? ' (szabály szerint)' : ''}`, live: x.dict.live || undefined, recognizer: x.dict.recognizer, ai })
    if (f.kind === 'ai') { d.s.aiStats.diffs++; if (choice === 'ai') d.s.aiStats.aiRight++; else d.s.aiStats.ruleRight++ }
  }
  function resolveFlag(f: DictFlag, choice: string, auto = false) {
    const x = s.value; if (!x) return
    switch (f.kind) {
      case 'similar': case 'ambig': {
        x.picks[f.key] = choice; x.resolved[f.key] = choice
        // v2.4 6. pont: a javítás maga a jóváhagyás – a választásból tanult szabály lesz (szakszó: a rendelő minden felhasználójára)
        if (f.kind === 'similar' && choice !== '__none' && f.data?.word) {
          const to = String(choice), cat = guessCat(to, { typeWords: db.value.types.map(t => norm(t.name).split(' ')[0]!), itemWords: db.value.items.map(i => norm(i.name).split(' ')[0]!) })
          dictStore().learn(String(f.data.word), to, { scope: 'rendelo', cat, source: 'javitas' })
        }
        applyParse(); break
      }
      case 'material': {
        // v2.20 4. pont 5–7.: jóváhagyás után az új anyag a törzsadatba és (a ma használt) a felhasznált anyagok közé kerül; meglévő anyag választásakor a hallott alak a szinonimája
        const heard = String(f.data?.heard || ''), next = !!f.data?.next
        let it: { id: string } | undefined
        if (choice.startsWith('new')) it = addHeardMaterial(db.value, choice.slice(4).trim() || String(f.data?.name || heard), heard, uid, f.data?.shade as string | undefined)
        else if (choice.startsWith('item:')) { const ex = db.value.items.find(i => i.id === choice.slice(5)); if (ex) { learnMatSynonym(ex, heard); it = ex } }
        x.picks[f.key] = it ? 'ok' : '__none'; x.resolved[f.key] = choice
        applyParse()
        if (it && !next && parsed.value.qty[it.id] !== undefined) confirmRow(it.id)
        break
      }
      case 'learn': {
        // v2.11b 6. pont 2.: a javaslat elfogadása a második egyező javítás → automatikus szabály; „Marad” → csak ez a diktálás
        x.picks[f.key] = choice; x.resolved[f.key] = choice
        if (choice === 'to' && f.data?.rule) dictStore().confirmRule(String(f.data.rule))
        applyParse(); break
      }
      case 'prebooked': {
        x.resolved[f.key] = choice
        if (choice !== 'none') {
          const n = Number(choice), unassigned = itemParse.value.done.filter(p => p.tooth === null && isBound(p.typeId)).map(p => p.typeId)
          const types = f.data?.typeId ? [f.data.typeId as string] : unassigned.length ? unassigned : x.planItems.filter(p => p.tooth === n).map(p => p.typeId)
          if (f.key.startsWith('pre:mat')) break
          types.forEach(t => addItemRaw(n, t))
          if (!types.length && !x.teeth.includes(n)) toggleTooth(n)
        }
        break
      }
      case 'chart': {
        x.resolved[f.key] = choice; const n = Number(f.data?.tooth), m = Number(choice)
        if (m !== n) {
          // v2.5 4. pont: a ⚠ sorban választott fog szabály lesz (a fogszámot említő mondatrészből)
          const phrase = clauseWithTooth(pipe.value.text, n)
          if (phrase && m) learnInterp({ phrase, cat: 'fogszám', fromTooth: n, tooth: m, from: phrase, to: `${toothLabel(m)} (nem ${n})` })
          swapTooth(n, m)
        }
        break
      }
      case 'qty': case 'life': { x.resolved[f.key] = choice; const it = f.data?.item as string; if (choice !== 'ok' && it) { x.overrides[it] = Number(choice); confirmRow(it); if (!auto) learnQty(it, Number(choice)) } else if (it) confirmRow(it); break }
      case 'ai': {
        x.resolved[f.key] = choice
        if (choice === 'ai') {
          if (f.data?.item) { if (f.data.add) addMaterial(f.data.item as string, false); x.overrides[f.data.item as string] = Number(f.data.qty); confirmRow(f.data.item as string); learnQty(f.data.item as string, Number(f.data.qty), f.data.add ? 'anyag' : 'mennyiség') }
          else if (f.data?.add) {
            if (f.data.swap) removeItem(f.data.swap as string)
            addItemRaw((f.data.tooth as number | null), f.data.typeId as string)
            // v2.5 4. pont: a ⚠ sorban választott művelet szabály lesz, ha a mondatrész a fogat is megnevezi
            const tooth = f.data.tooth as number | null, typeId = f.data.typeId as string, phrase = tooth ? clauseWithTooth(pipe.value.text, tooth) : null
            if (phrase) learnInterp({ phrase, cat: 'művelet', tooth, typeId, from: phrase, to: `${toothLabel(tooth)} – ${db.value.types.find(t => t.id === typeId)?.name || typeId}` })
          }
          else if (f.data?.key) removeItem(f.data.key as string)
        }
        break
      }
      default: x.resolved[f.key] = choice
    }
    flagLog(f, choice, auto)
  }
  /** a megerősített mennyiségi szabály (5. pont): az adott mintára már nem kérdez rá */
  function autoRules() {
    const x = s.value; if (!x || x.recordId) return
    const rules = dictStore().s.qtyRules; if (!rules.length) return
    reviewC.value.filter(f => f.kind === 'qty' && f.data?.pattern && !x.resolved[f.key]).forEach(f => {
      const r = rules.find(v => v.pattern === f.data!.pattern); if (!r) return
      resolveFlag(f, r.outcome === 'szam' ? String(f.data!.qty) : String(f.data!.alt), true)
    })
  }
  /** a fogtérképpel ellenőrzött / ⚠ választással javított fogszám cseréje (kézi felvitelre is) */
  function swapTooth(n: number, m: number) {
    const x = s.value; if (!x || n === m) return
    // B-054: a diktált fog cseréje után a választott fog is a diktálásból jön (a szöveggel együtt mozog)
    if ((x.dictTeeth || []).includes(n) && !x.teeth.includes(m)) x.dictTeeth = [...x.dictTeeth!.filter(t => t !== n), m]
    x.teeth = x.teeth.filter(t => t !== n); if (!x.rmTeeth.includes(n)) x.rmTeeth.push(n)
    if (!x.teeth.includes(m)) x.teeth.push(m)
    x.rmTeeth = x.rmTeeth.filter(t => t !== m)
    if (x.assign[n]) { x.assign[m] = [...new Set([...(x.assign[m] || []), ...x.assign[n]!])]; delete x.assign[n] }
    x.planItems = x.planItems.map(p => (p.tooth === n ? { ...p, tooth: m } : p))
    if (x.manualSurf[n]) { x.manualSurf[m] = [...new Set([...(x.manualSurf[m] || []), ...x.manualSurf[n]!])]; delete x.manualSurf[n] }
    x.toothSub[n] = m; x.focusTooth = m
    applyParse()
  }
  watch(() => !!s.value?.fromFile, v => { dictStore().noLearn = v }, { flush: 'sync' })
  /** kézi javítás naplózása a diktálás után (5. pont, 3.a alpont) */
  function logCorrection(kind: string, final: string, interpreted: string) {
    const x = s.value; if (!x || !x.text.trim() || x.recordId) return
    dictStore().addLog({ source: 'auto', kind, raw: x.dict.live || x.text, interpreted, final, live: x.dict.live || undefined, recognizer: x.dict.recognizer })
  }
  /** a Whisper szakszó-listája: előjegyzett tételek → kezelések és anyagok → szótár → tanult kifejezések */
  /** v2.6 2. pont: a szakszó-szöveg alkalmi része – tervezett kezelés, fog, a csomag anyagai, az előző alkalom következő lépése; a laborban kitalált terv is megadható */
  const promptText = (style?: PromptStyle, lab?: { types: string[]; teeth: number[] }) => {
    const x = s.value
    const planTypes = lab ? lab.types : [...new Set([...(x?.planItems.map(p => p.typeId) || []), ...(x?.types || [])])]
    const planTeeth = lab ? lab.teeth : [...new Set((x?.planItems || []).map(p => p.tooth).filter((n): n is number => !!n))]
    const pkg = pkgForItems(db.value, planTypes.map(t => ({ tooth: planTeeth[0] ?? null, typeId: t, surfaces: [] })))
    const plannedMats = Object.keys(pkg).map(id => db.value.items.find(i => i.id === id)?.name || '').filter(Boolean)
    const nextSteps = !lab && x ? previousNextSteps(db.value, x.patientId, x.recordId).filter(n => /\d|[a-zá-ű]{4,}/i.test(n)) : []
    return buildPrompt({ plannedTypes: planTypes, plannedTeeth: planTeeth, plannedMats, nextSteps, types: db.value.types, items: db.value.items, learned: dictStore().s.personal.filter(p => p.active).map(p => p.to), macros: dictStore().s.macros.filter(m => m.active).map(m => m.name), style: style || dictStore().eff.promptStyle })
  }
  /** AI-értelmezés (17. pont, csak a demóban kapcsolóval): a szabályalapú mellett fut, az eltérés ⚠ */
  async function runAi() {
    const x = s.value, d = dictStore(); if (!x || !d.s.prefs.ai || !x.text.trim() || x.recordId || typeof navigator === 'undefined' || !navigator.onLine) return
    x.ai = { state: 'run', model: '', items: [], materials: [], error: '' }
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), 10000)
    // v2.13 4. pont: AI-hívásnapló tartalom nélkül (idő, funkció, modell, felhasználó, siker / hiba, időtartam)
    const t0 = Date.now(), user = docName(x.doctorId)
    let logged = false
    const log = (ok: boolean, o: Parameters<typeof aiErrOf>[0] = {}, model = '') => { if (logged) return; logged = true; logAiCall({ fn: 'ai-ertelmezes', model: model || d.aiInfo.model || '', user, ok, ms: Date.now() - t0, ...(ok ? {} : { err: aiErrOf(o), status: o.status }) }) }
    try {
      const chart = patients.latestStatus(x.patientId)?.teeth || {}
      // v2.21 (B-107): az AI a szabályalapú értelmező fogszámait kapja; más fogszámú tétel nem fogadható el tőle
      const aiText = stripIds(pipe.value.cleaned, patient.value)
      const teeth = [...new Set([...allowedTeeth(parseText.value, x.planItems.map(p => p.tooth), db.value), ...parsed.value.teeth, ...[...itemParse.value.done, ...itemParse.value.suggested].flatMap(p => [...(p.tooth ? [p.tooth] : []), ...(p.range || [])])])]
      // v2.23 (B-125): a szabályalapú értelmező műveletei – más művelet csak akkor fogadható el az AI-tól, ha a szövegben nyoma van
      const ruleOps = [...new Set([...itemParse.value.done, ...itemParse.value.suggested].map(p => p.typeId))]
      // v2.26b 5. pont 4.: a nem értett szakaszok (betegazonosító nélkül) – a javaslat a kérdésblokkba kerül, magától nem
      const gaps = notUnderstood.value.map(g => stripIds(g, patient.value).replace(/…/g, ' ').trim()).filter(g => g.length > 2).slice(0, 5)
      const r = await fetch('/api/diktalas/ertelmezes', { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json', 'x-molio-device': d.s.deviceId },
        // v2.13 4. pont: betegazonosító (név, TAJ, születési dátum, cím, telefon, e-mail) nem kerül az AI-hívásba
        body: JSON.stringify({ text: aiText, hints: toothHints(aiText, db.value), teeth, ops: ruleOps, gaps, types: db.value.types.map(t => ({ id: t.id, name: t.name, code: t.code, variantOf: t.variantOf, kw: t.kw })), items: db.value.items.map(i => ({ id: i.id, name: i.name, unit: i.unit, kw: i.kw })), planned: x.planItems.map(p => ({ tooth: p.tooth, typeId: p.typeId })), chart: Object.fromEntries(x.planItems.filter(p => p.tooth).map(p => [p.tooth, chart[p.tooth!] || []])) }) })
      const j = await r.json().catch(() => null) as { ok?: boolean; model?: string; result?: { items?: any[]; materials?: any[]; dropped?: string[] }; exhausted?: boolean; leftPct?: number | null; badShape?: boolean } | null
      if (j?.leftPct !== undefined) d.aiInfo.leftPct = j.leftPct
      // v2.4 19. pont 3.: a keret elfogyásakor magától kikapcsol és szavakkal jelez
      if (j?.exhausted) { d.aiInfo.exhausted = true; d.s.prefs.ai = false; d.aiInfo.note = 'Az AI-értelmezés most ki van kapcsolva – a keret elfogyott' }
      if (!r.ok || !j?.ok || !j.result) { log(false, { status: r.status, exhausted: !!j?.exhausted, parse: !j || !!j.badShape }); x.ai = { state: 'err', model: '', items: [], materials: [], error: j?.exhausted ? 'a mai AI-keret elfogyott' : 'az AI-értelmezés nem érhető el' }; return }
      log(true, {}, j.model)
      const okType = (id: string) => db.value.types.some(t => t.id === id), okItem = (id: string) => db.value.items.some(i => i.id === id)
      const items = (j.result.items || []).filter(i => i && okType(i.typeId)).map(i => ({ tooth: Number.isInteger(i.tooth) && allTeeth('permanent').concat(allTeeth('primary')).includes(i.tooth) ? i.tooth : null, typeId: String(i.typeId), status: i.status === 'suggested' ? 'suggested' : 'done' }))
      const said = (j.result.materials || []).filter(m => m && okItem(m.item) && Number(m.qty) > 0).map(m => ({ item: String(m.item), qty: Number(m.qty) }))
      const materials = saidMaterials(said, aiText, db.value.items)
      // v2.20 (B-101): speciális díjlista-változat (nehéz, sebészi, fogszétvágás…) csak akkor, ha kimondták; B-107: csak a szövegből levezethető fogon
      const ops = screenAiOps(plainAiItems(items, x.text, db.value.types), [aiText, parseText.value], db.value.types, ruleOps, x.planItems.map(p => p.typeId))
      const scr = screenAiTeeth(ops.items, teeth)
      const gh = screenGapHints((j.result as { gaps?: unknown }).gaps, gaps, db.value.types, db.value.items, teeth)
      x.ai = { state: 'done', model: j.model || '', items: scr.items, materials, error: '', dropped: [...ops.dropped, ...scr.dropped, ...(j.result.dropped || [])], gaps: gh.hints }
      d.s.aiStats.runs++
    } catch (e) { log(false, { aborted: (e as Error)?.name === 'AbortError' }); x.ai = { state: 'err', model: '', items: [], materials: [], error: 'az AI-értelmezés nem érhető el' } } finally { clearTimeout(to) }
  }
  const confirmRow = (id: string) => { const x = s.value; if (x && !x.confirmedRows.includes(id)) x.confirmedRows.push(id) }
  function setChecked(id: string, on: boolean) { const x = s.value; if (!x) return; if (on && rows.value.find(r => r.id === id)?.sug) { addPkg(id); return } if (!on) x.pkgOk = (x.pkgOk || []).filter(v => v !== id); x.unchecked = on ? x.unchecked.filter(v => v !== id) : [...x.unchecked, id] }
  function setQty(id: string, v: number) {
    if (!s.value) return
    const before = rows.value.find(r => r.id === id)?.qty
    s.value.overrides[id] = Math.max(0, Number(v) || 0); confirmRow(id)
    if (before !== undefined && before !== s.value.overrides[id]) { logCorrection('mennyiseg', `${db.value.items.find(i => i.id === id)?.name || id}: ${before} → ${s.value.overrides[id]}`, `${before}`); learnQty(id, s.value.overrides[id]!) }
  }
  function resetQty(id: string) { if (s.value) delete s.value.overrides[id] }
  function addMaterial(id: string, learnIt = true) {
    const x = s.value; if (!x) return; if (!x.extra.includes(id)) x.extra.push(id); setChecked(id, true); if (x.overrides[id] === undefined) x.overrides[id] = 1
    // v2.5 4. pont: ha a szövegben ismeretlen szó maradt, és az orvos kézzel adja hozzá az anyagot, a kifejezésből szabály lesz („kérek öt tampont” → Vattatampon)
    if (learnIt && pipe.value.unknown.length && !x.recordId && x.text.trim()) {
      const phrase = clauseWithWord(pipe.value.text, pipe.value.unknown), it = itemOf(id)
      if (phrase && it) { const r = learnInterp({ phrase, cat: 'anyag', item: id, qty: x.overrides[id]!, from: phrase, to: `${it.name} ${x.overrides[id]} ${it.unit}` }); if (r) x.interpItem = { ...(x.interpItem || {}), [id]: r.id } }
    }
  }

  const fee = itemTotal
  /** a kiadandó gyártási tételek előnézete (lejárat szerint) */
  const trimLots = (l: LotUse[], drop: number) => l.slice().reverse().map(u => { const q = Math.min(u.qty, drop); drop -= q; return { ...u, qty: u.qty - q } }).filter(u => u.qty > 0).reverse()
  /** v2.24 3. pont: ugyanaz, mint amit a mentés levon és a kartonba ír; lezárt kezelésnél a kartonban lévő tétel, csak a többlet újabb */
  const lotPreview = (id: string, qty: number): LotUse[] => {
    const x = s.value; if (!db.value.items.find(i => i.id === id)?.lotTracked) return []
    const old = x?.recordId ? db.value.records.find(r => r.id === x.recordId)?.materials.find(m => m.item === id) : undefined
    const diff = qty - (old?.qty || 0), next = diff > 0 ? previewLots(db.value, id, diff, x?.date, !!x?.lotOk?.includes(id)) : []
    return [...(diff < 0 ? trimLots(old?.lots || [], -diff) : old?.lots || []), ...next]
  }
  /** v2.24 3. pont 7.: az anyagok, amelyekből csak lejárt tétel van (vagy az érvényes nem elég) – a Lezárás előtt megerősítendő */
  /** v2.25 5. pont 1a.: a tisztázandó anyag nem vonódik le */
  const heldOff = <T extends { item: string }>(h: { mats: T[]; held: string[] }) => ({ mats: h.mats.filter(m => !heldMats.value.has(m.item)), held: [...new Set([...h.held, ...h.mats.filter(m => heldMats.value.has(m.item)).map(m => m.item)])] })
  const lotAsks = computed<LotAsk[]>(() => {
    const x = s.value; if (!x || x.mode !== 'treat') return []
    const rec = x.recordId ? db.value.records.find(r => r.id === x.recordId) : undefined
    const mats = heldOff(holdFlagged(deductible(rows.value), lifeNotes.value, x.lifeOk || {})).mats.filter(m => !x.lotOk?.includes(m.item))
      .flatMap(m => { const o = rec?.materials.find(v => v.item === m.item); return o?.noStock ? [] : [{ item: m.item, qty: m.qty - (o?.qty || 0) }] })
    return expiredOnly(db.value, mats, x.date)
  })
  /** „Igen, ezt”: a lejárt tétel kerül a kartonba, megjelölve */
  function confirmExpired(item: string) { const x = s.value; if (x && !x.lotOk?.includes(item)) x.lotOk = [...(x.lotOk || []), item] }
  /** v2.24 4. pont 5.: a tervezett kezelés várható anyagai közül amiből csak lejárt tétel van – már a kezelés indításakor */
  const startExpired = computed<LotAsk[]>(() => {
    const x = s.value; if (!x || x.mode !== 'treat' || x.recordId || !x.planItems.length) return []
    return expiredOnly(db.value, Object.entries(pkgForItems(db.value, x.planItems)).map(([item, qty]) => ({ item, qty })), x.date)
  })
  const cost = computed(() => rows.value.filter(r => r.checked && r.qty > 0).reduce((sum, r) => sum + r.qty * (db.value.items.find(i => i.id === r.id)?.price || 0), 0))
  const consents = computed(() => (s.value ? db.value.consents.filter(c => c.sessKey === s.value!.key || (s.value!.recordId && c.recordId === s.value!.recordId)) : []))

  /* ---------- csatolmányok ---------- */
  const attachments = computed(() => (s.value ? db.value.attachments.filter(a => a.sessKey === s.value!.key || (s.value!.recordId && a.recordId === s.value!.recordId)) : []))
  async function upload(files: FileList | File[], type: string, note: string) {
    const x = s.value; if (!x) return { count: 0, memOnly: 0 }
    const repo = useRepository()
    let memOnly = 0; const list = [...files]
    for (const f of list) {
      const id = 'a' + uid()
      const ok = await repo.putFile(id, f); if (!ok) memOnly++
      db.value.attachments.push({ id, patientId: x.patientId, recordId: x.recordId, sessKey: x.recordId ? null : x.key, type: guessDocType(f.name, type), name: f.name, mime: f.type || '', size: f.size, date: today(), note })
      // v2.28 1. pont: a lezárt kezelés szerkesztése közben feltöltött csatolmány – a „Törlés” ezt is elveti
      if (x.recordId) x.editAtt = [...(x.editAtt || []), id]
    }
    return { count: list.length, memOnly }
  }

  /* ---------- mentés ---------- */
  /** a munkamenetben (illetve a lezárt kezelés szerkesztése közben) feltöltött csatolmányok és a munkamenet nyilatkozatai törlődnek */
  function dropSessionFiles(x: Session, editToo: boolean) {
    const repo = useRepository(), mine = (a: { id: string; sessKey?: string | null }) => a.sessKey === x.key || (editToo && (x.editAtt || []).includes(a.id))
    db.value.attachments.filter(mine).forEach(a => repo.deleteFile(a.id))
    db.value.attachments = db.value.attachments.filter(a => !mine(a))
    db.value.consents = db.value.consents.filter(c => c.sessKey !== x.key)
  }
  /** v2.28 1. pont: „Kilépés, piszkozat marad” – a v2.2 4. pont szerinti működés: a diktált szöveg 7 napig piszkozat, „Folytatás”-sal visszaállítható */
  function cancel() {
    const x = s.value; if (!x) return
    saveDraft()
    dropSessionFiles(x, false)
    s.value = null
    resetParse()
  }
  /** v2.28 1. pont (B-167): „Törlés” – a nem mentett kezelés elvetése: diktálás, tételek, anyagok, kérdések, piszkozat, a munkamenetben feltöltött
   * csatolmány és nyilatkozat; a Mai pácienseknél újra „Indítás”. Lezárt kezelés szerkesztésénél csak a szerkesztés vész el (a mentett kezelés érintetlen),
   * a szerkesztés közben feltöltött csatolmány is törlődik. A verziófrissítés előtti automatikus piszkozatmentés ettől független. */
  function discard() {
    const x = s.value; if (!x) return
    if (!x.recordId) { if (x.ownDraft) db.value.drafts = db.value.drafts.filter(d => d.sess !== x.key); else dropDraft(x.patientId, x.appointmentId) }
    dropSessionFiles(x, true)
    s.value = null
    restored.value = false
    resetParse()
  }
  const hasUnsaved = computed(() => !!s.value && ((!!s.value.text.trim() && !s.value.recordId) || attachments.value.some(a => a.sessKey === s.value!.key || (s.value!.editAtt || []).includes(a.id))
    // v2.28 1. pont: lezárt kezelés szerkesztésénél a módosított szöveg is mentetlen tartalom
    || (!!s.value.recordId && s.value.text !== (db.value.records.find(r => r.id === s.value!.recordId)?.text ?? s.value.text))))

  /** v2.12 1. pont: a mentés előtti ellenőrzések (a záró összesítő csak ezek után nyílik meg); hiba / kérdés, vagy null, ha menthető */
  function precheck(choice?: PlanChoice): { error: string; scroll?: string } | { ask: NonNullable<ReturnType<typeof saveQuestion>> } | { lotAsk: LotAsk } | null {
    const x = s.value; if (!x) return { error: 'Nincs folyamatban lévő kezelés.' }
    // v2.14 8. pont: a rögzített tartalommal egyező tervezett státuszfelvétel / paro-státusz elvégzett (eltérésnél megerősítés kell)
    autoConfirmVisit()
    // v2.25 5. pont 1a.: a megválaszolatlan kérdés nem akadályozza a mentést – a tétel „Tisztázandó” marad
    // v2.7d (6. alpont): ha maradt megerősítetlen tervezett tétel, a mentés előtt egyszer összesítő kérdés („Egyenként” az alapértelmezett)
    if (pendingPlan.value.length) {
      if (!choice || choice === 'one') return { ask: saveQuestion(pendingPlan.value.length)! }
      applyChoice(items.value, choice, x)
    }
    if (!items.value.length && !x.text.trim()) return { error: 'Válassz kezelést vagy diktálj leírást.' }
    if (rowsWarn.value) return { error: `${rowsWarn.value} ⚠ jelölésű anyagsort meg kell erősíteni (Megerősítem, vagy módosítsd a mennyiséget), mielőtt a kezelés véglegesíthető.` }
    // v2.24 3. pont 7.: a program magától nem von le lejárt tételből
    if (lotAsks.value.length) return { lotAsk: lotAsks.value[0]! }
    return null
  }
  /** v2.12 1. pont: a laikus változat jelöltjei és szövege (a mentéskor a kartonra, a záró összesítőben előnézetként) */
  function layFor(rec: Parameters<typeof patientInfoDraft>[1], book: { date: string; time: string }[] = []) {
    const x = s.value!
    const devTxt = summaryLines.value.filter(l => l.id.startsWith('dev:')).map(l => l.text)
    // v2.11c 1. pont 6.: minden szabad mondat (és eltérés-mondat) jelöltként a kiküldési előnézetbe kerül – ott vehető ki / tehető be, javítható
    const cands: LayCand[] = [
      ...layFree.value.map(l => ({ id: l.id, cat: l.cat, text: l.text, flag: l.forced ? [] : l.flag, on: l.included })),
      ...devTxt.map((t, i) => ({ id: 'dev:' + i, cat: 'elteres' as const, text: t, flag: [], on: !!x.sumLayDev })),
    ]
    const lf = cands.filter(c => c.on)
    const lay = patientInfoDraft(db.value, rec, { advice: lf.filter(l => l.cat === 'tanacs').map(l => l.text), notes: lf.filter(l => l.cat !== 'tanacs').map(l => l.text), book,
      // B-058: az érzéstelenítésről szóló tanács csak diktált érzéstelenítés, érzéstelenítés tétel vagy érzéstelenítő anyag mellett
      anesthesia: anesthLines.value.length > 0 || hasAnesthesia(db.value, rec.typeIds, rows.value.filter(r => r.checked && r.qty > 0).map(r => r.id)) })
    return { cands, lay }
  }
  /** B-056: a diktált következő teendőt már lefedő meglévő jövőbeli időpont (a kifejezetten elfogadott javaslat-időpontnál nincs) */
  function keptFor(g: SugDraft) {
    const x = s.value; if (!x || g.book || !g.due) return null
    return keptAppt(patientFuture(db.value, x.patientId, x.appointmentId).filter(a => a.date > x.date), g.typeId, g.due) // v2.21 (B-112): az aznapi időpont nem a következő ülés
  }
  /** v2.12 1. pont: a záró összesítő sorai (karton, készlet, következő időpont, recall, tájékoztató) és a tájékoztató előnézete
   * B-056: previewFor – a tájékoztató előnézete a pipák szerint (a ténylegesen lefoglalt / megtartott időponttal) */
  function closing(): { rows: ClosingRow[]; preview: string; previewFor: (p: ClosingPick) => string } | null {
    const x = s.value; if (!x) return null
    // v2.26a 8. pont 3.: a Lezárás megnyitásakor frissül a Jelentés
    refreshReport()
    const lifeHold = heldOff(holdFlagged(deductible(rows.value), lifeNotes.value, x.lifeOk || {}))
    const item = (id: string) => db.value.items.find(i => i.id === id)
    const tname = (id: string) => db.value.types.find(t => t.id === id)?.name || id
    const done = doneItems.value
    const typeIds = [...new Set(done.map(i => i.typeId))]
    const teeth = [...new Set(done.map(i => i.tooth).filter((n): n is number => !!n))].sort((a, b) => a - b)
    const surf: SurfaceMap = {}; teeth.forEach(n => { if (surfaces.value[n]?.length) surf[n] = [...surfaces.value[n]!] })
    const pat = patient.value
    const next = suggestList.value.filter(g => isNextStep(g) && g.due).map(g => ({ g, kept: keptFor(g) })).map(v => ({ ...v, slot: v.kept ? null : v.g.book || sugSlot(v.g) })).filter(v => !!v.slot || !!v.kept)
      .map(v => ({ key: v.g.key, date: v.slot?.date || '', time: v.slot?.time || '', typeName: tname(v.g.typeId), due: v.g.due, kept: v.kept ? { date: v.kept.date, time: v.kept.start } : null }))
    // v2.21 (B-113): az anyag neve a felvett alakban
    const mn = (id: string) => { const it = item(id), name = it?.name || id; return { name, label: recordedMat(name, it?.group === NEW_GROUP) } }
    const rowsOut = closingRows({
      done: done.map(i => ({ tooth: i.tooth, surfaces: i.tooth ? surf[i.tooth] || i.surfaces : [], typeName: tname(i.typeId), typeId: i.typeId })),
      summary: summaryLines.value.length > 0,
      mats: lifeHold.mats.map(m => ({ ...mn(m.item), qty: m.qty, unit: item(m.item)?.unit || '' })),
      held: lifeHold.held.map(id => ({ ...mn(id), qty: rows.value.find(r => r.id === id)?.qty || 0, unit: item(id)?.unit || '' })),
      next,
      recall: typeIds.map(id => db.value.types.find(t => t.id === id)).filter(t => !!t && (t.recallMonths || 0) > 0).map(t => ({ typeId: t!.id, typeName: t!.name, months: t!.recallMonths! })),
      date: x.date,
      infoChannels: infoChannels(pat),
      editing: !!x.recordId, clarify: x.recordId ? 0 : clarifyNow.value.length,
      // v2.12c 11. pont 4.: a felismert státusz és parodontális adat egy-egy sorként
      status: { teeth: statusChanges.value.length, warn: statusChanges.value.filter(c => c.warn).length },
      perio: perioCount(),
      // v2.14 8. pont: a vizit fajtája egy sorban, eltérésnél jelzéssel
      visit: { text: visitLine(visitNow.value), ...(visitDiff.value ? { warn: visitDiff.value.text } : {}) },
    })
    const rec = { patientId: x.patientId, doctorId: x.doctorId, date: x.date, typeIds, teeth, surfaces: surf }
    const previewFor = (p: ClosingPick) => (x.recordId ? '' : layFor(rec, next.filter(n => !n.kept && n.date && p.book[n.key]).map(n => ({ date: n.date, time: n.time }))).lay)
    const preview = previewFor({ stock: true, book: Object.fromEntries(next.map(n => [n.key, !n.kept])), recall: {}, info: true })
    return { rows: rowsOut, preview, previewFor }
  }

  /** jóváhagyás: a kartonba kerül, az anyagok levonódnak a raktárból; visszaadja a készlet-figyelmeztetéseket és a státuszjavaslatot
   * v2.12 1. pont: a záró összesítő pipái (pick) szerint – a ki nem pipált lépés nem fut le (alapértelmezés: minden lépés a korábbi módon) */
  function approve(choice?: PlanChoice, pick?: ClosingPick) {
    const x = s.value; if (!x) return null
    const pre = precheck(choice)
    if (pre) return pre
    // v2.12 1. pont: a következő időpont foglalása a záró összesítő pipája szerint
    if (pick) Object.entries(pick.book).forEach(([key, on]) => { const g = suggestList.value.find(v => v.key === key); if (g) setSuggestion(key, { book: on ? (g.book || sugSlot(g)) : null }) })
    // v2.11 5. pont: a jelzett (el nem fogadott) mennyiség nem vonódik le – a kartonon átnézésre jelölve marad
    const lifeHold = heldOff(holdFlagged(deductible(rows.value), lifeNotes.value, x.lifeOk || {}))
    // v2.12 1. pont: a ki nem pipált készletlevonás nem fut le – a kartonon átnézésre jelölve marad
    const skipped = pick && !pick.stock && !x.recordId ? lifeHold.mats : []
    const mats = skipped.length ? [] : lifeHold.mats
    // v2.11 7. pont 5.: megválaszolatlan kétértelműség – a legvalószínűbb jelölt érvényes, jelölve marad a kartonon
    const reviewMarks = [
      ...skipped.map(m => { const it = db.value.items.find(v => v.id === m.item); return `Készletlevonás kihagyva a lezáráskor: ${it?.name || m.item} ${m.qty} ${it?.unit || ''}` }),
    ]
    const before: Record<string, number> = {}; db.value.items.forEach(i => { before[i.id] = i.stock })
    const done = doneItems.value
    const typeIds = [...new Set(done.map(i => i.typeId))]
    const teeth = [...new Set(done.map(i => i.tooth).filter((n): n is number => !!n))].sort((a, b) => a - b)
    const surf: SurfaceMap = {}; teeth.forEach(n => { if (surfaces.value[n]?.length) surf[n] = [...surfaces.value[n]!] })
    const tn = typeNames(db.value, typeIds)
    let infoQueued = false
    let infoSent: string[] = []
    let infoText = ''
    // v2.4 8. pont: a „Nem történt meg” jelölés a kezelés rögzítését nem módosítja; a megjegyzés a következő alkalom „következő lépése”
    const notDone = Object.entries(x.notDone).map(([k, note]) => { const [t, typeId] = k.split(':'); return { tooth: Number(t) || null, typeId: typeId!, note } })
    // v2.19b 3. pont 8.: a diktálásban tagadott előjegyzett tétel „nem végeztük el” – a terv a következő alkalomra megmarad
    items.value.filter(i => i.state === 'notdone' && !(i.key in x.notDone)).forEach(i => notDone.push({ tooth: i.tooth, typeId: i.typeId, note: 'diktálás: nem végeztük el' }))
    // v2.25 5. pont 1a.: a megválaszolatlan kérdések tételei – díj és készletlevonás nélkül, az elhangzott szöveggel
    const clarify = x.recordId ? [] : clarifyNow.value
    const common = { ...(clarify.length ? { clarify } : {}), reviewMarks: reviewMarks.length ? reviewMarks : undefined, notDone: notDone.length ? notDone : undefined, doctorId: x.doctorId, typeIds, teeth, surfaces: surf, items: items.value.filter(i => (i.state === 'done' && !heldKeys.value.has(i.key)) || i.state === 'postponed').map(i => ({ id: uid(), tooth: i.tooth, typeId: i.typeId, surfaces: i.surfaces, origin: i.origin, state: i.state as 'done' | 'postponed', fee: i.fee, ...(i.state === 'done' && itemShade.value[i.key] ? { shade: itemShade.value[i.key] } : {}) })) as VisitItem[], planned: x.planned, extended: extendedTeeth.value.length > 0, text: dropViewCmds(keptText(x)), fee: fee.value, sterBatch: x.sterBatch, visitKinds: [...visitNow.value] }
    const item = (id: string) => db.value.items.find(i => i.id === id)
    let recId: string
    let proRegen = false
    if (x.recordId) {
      const rec = db.value.records.find(r => r.id === x.recordId)!
      const old: Record<string, number> = {}; rec.materials.forEach(m => { old[m.item] = m.qty })
      const nw: Record<string, number> = {}; mats.forEach(m => { nw[m.item] = m.qty })
      const newMats: (typeof mats[number] & { lots: LotUse[]; noStock?: boolean })[] = mats.map(m => ({ ...m, ...(rec.materials.find(o => o.item === m.item)?.noStock ? { noStock: true } : {}), lots: rec.materials.find(o => o.item === m.item)?.lots?.map(l => ({ ...l })) || [] }))
      new Set([...Object.keys(old), ...Object.keys(nw)]).forEach(id => {
        const diff = (nw[id] || 0) - (old[id] || 0)
        const it = item(id); if (!diff || !it) return
        // v2.20 4. pont 8.: készletlevonás nélkül rögzített (hiányos adatú) anyagnál az utólagos módosítás sem mozgat készletet
        if (it.incomplete || rec.materials.find(o => o.item === id)?.noStock) { const m = newMats.find(v => v.item === id); if (m) m.noStock = true; return }
        const nm = newMats.find(m => m.item === id)
        let lots: LotUse[] = []
        if (diff > 0) { lots = consumeStock(db.value, it, diff, x.date, !!x.lotOk?.includes(id)); if (nm) nm.lots = [...(nm.lots || []), ...lots] }
        else {
          const oldLots = rec.materials.find(o => o.item === id)?.lots || []
          returnStock(db.value, it, -diff, oldLots)
          if (nm) { let left = -diff; nm.lots = (nm.lots || []).slice().reverse().map(l => { const q = Math.min(l.qty, left); left -= q; return { ...l, qty: l.qty - q } }).filter(l => l.qty > 0).reverse() }
        }
        db.value.movements.push({ id: uid(), item: id, date: today(), qty: -diff, kind: 'corr', recordId: rec.id, patientId: rec.patientId, note: 'Kezelés utólagos módosítása (' + fmtDate(rec.date) + ')', lots: diff > 0 ? lots : undefined })
      })
      rec.editLog = [...(rec.editLog || []), { at: today() + ' ' + fromMin(nowMin()), by: db.value.doctors.find(d => d.id === x.doctorId)?.name || '', note: 'Utólagos módosítás' }]
      const sigBefore = recordContentSig(rec)
      Object.assign(rec, common, { materials: newMats.map(m => ({ ...m, lots: m.lots?.length ? m.lots : undefined, cost: m.qty * (item(m.item)?.price || 0) })) }); recId = rec.id
      // B-153: utólagos szerkesztés után a Jelentés a módosult tételekből
      refreshRecordReport(db.value, rec)
      // v2.14 6. pont (B-074): az utólag átírt (vagy kifejezett ↻-re újraírt) szakmai összefoglaló a kartonba; az átírás a jóváhagyási naplóba
      // (ki, mikor, az eredeti AI-szöveg, az előző és az új szöveg). Változatlan szövegnél a mentett összefoglaló érintetlen marad.
      const proNew = x.pro?.state === 'done' ? x.pro.text?.trim() : ''
      const proOld = rec.summary?.pro
      if (proNew && proNew !== proOld?.text.trim()) {
        const by = docName(x.doctorId), at = new Date().toISOString()
        const ai = x.pro!.ai || null
        const pro = { text: proNew, ai, edited: !!ai && proNew !== ai.trim(), ...(x.pro!.model ? { model: x.pro!.model } : {}), ...(proCheck.value && !proCheck.value.ok ? { flags: proCheck.value.flags } : {}) }
        const later = { by, at, ai: ai || '', prev: proOld?.text || '', final: proNew }
        if (rec.summary) {
          rec.summary.pro = pro
          rec.summary.approval = rec.summary.approval ? { ...rec.summary.approval, later: [...(rec.summary.approval.later || []), later] } : { ...approvalLog(by, ai ? [{ id: 'pro', kind: 'pro', ai, final: proNew }] : []), later: [later] }
        } else {
          const sl = summaryLines.value
          rec.summary = { text: summaryText(sl), aiLines: 0, layDev: false, pro, approval: { ...approvalLog(by, ai ? [{ id: 'pro', kind: 'pro', ai, final: proNew }] : []), later: [later] } }
        }
      }
      // B-156: ha a tételek vagy az anyagok változtak, a tényrész azonnal a mostani sorokból; az AI-összefoglaló elavult (rejtve, újragenerálódik); a frissítés a jóváhagyási naplóba
      proRegen = summaryAfterEdit(rec, { changed: sigBefore !== recordContentSig(rec), text: summaryText(summaryLines.value), by: docName(x.doctorId), at: new Date().toISOString(), proKept: !!proNew && proNew !== proOld?.text.trim() })
    } else {
      recId = uid()
      const used = mats.map(m => {
        const it = item(m.item); if (!it) return { ...m }
        const cost = m.qty * it.price
        // v2.20 4. pont 8.: a hiányos adatú új anyagnál nincs készletlevonás (az asszisztens pótolja az adatait)
        if (it.incomplete) return { ...m, cost, noStock: true }
        const lots = consumeStock(db.value, it, m.qty, x.date, !!x.lotOk?.includes(m.item))
        db.value.movements.push({ id: uid(), item: m.item, date: x.date, qty: -m.qty, kind: 'use', recordId: recId, patientId: x.patientId, note: tn, lots: lots.length ? lots : undefined })
        return { ...m, cost, lots: lots.length ? lots : undefined }
      })
      countPkg()
      // v2.6 8. pont: a véglegesített összefoglaló jelölés nélkül kerül a kartonra; a laikus változatba az eltérés csak a kapcsolóval
      const sl = summaryLines.value
      // 4a: a jóváhagyáskor a nem törölt jelölt mondatok elfogadottnak számítanak – a kartonra jelölés nélkül kerülnek
      const summary: TreatmentRecord['summary'] = sl.length ? { text: summaryText(sl), aiLines: sl.filter(l => l.id.startsWith('dev:') || l.id.startsWith('free:')).length, layDev: !!x.sumLayDev } : undefined
      // v2.13 9. pont: a Mentés egyben jóváhagyás – a szakmai összefoglaló (AI-szöveg vagy az orvos által átírt) a kartonba; AI nélkül a tételes összefoglaló marad
      const by = docName(x.doctorId)
      // v2.18 (B-090): elavult szöveg nem menthető – csak a mentéskori adatokhoz készült (vagy az orvos által átírt) szöveg kerül a kartonba
      const proFresh = x.pro?.state === 'done' && (x.pro.sig === proSig.value || !!x.pro.edited) && (x.pro.isig === undefined || x.pro.isig === proItemSig.value || !!x.pro.edited)
      const proT = proFresh ? x.pro?.text?.trim() : undefined
      if (summary && proT) summary.pro = { text: proT, ai: x.pro?.ai || null, edited: !!x.pro?.ai && proT !== x.pro.ai.trim(), ...(x.pro?.model ? { model: x.pro.model } : {}), ...(proCheck.value && !proCheck.value.ok ? { flags: proCheck.value.flags } : {}) }
      // v2.13 2. pont: jóváhagyási napló – ki, mikor; az AI-mondatok eredetije és végleges alakja (átírva / törölve)
      if (summary) {
        const aiOf = (id: string) => (id.startsWith('dev:') ? x.sumAi?.lines[id] : freeLines.value.find(l => l.id === id && l.mark === 'ai') ? x.sumAi?.free?.[id]?.text : undefined)
        const lineIds = [...new Set([...Object.keys(x.sumAi?.lines || {}), ...Object.keys(x.sumAi?.free || {})])]
        const items = [
          ...(proFresh && x.pro?.ai ? [{ id: 'pro', kind: 'pro' as const, ai: x.pro.ai, final: proT || null }] : []),
          ...lineIds.map(id => ({ id, kind: 'line' as const, ai: aiOf(id), final: (x.sumDel || []).includes(id) ? null : sl.find(l => l.id === id)?.text ?? null })),
        ]
        const log = approvalLog(by, items)
        if (log.items.length) summary.approval = log
      }
      const rec = { id: recId, patientId: x.patientId, appointmentId: x.appointmentId, date: x.date, time: x.time, ...common, materials: used, eeszt: { status: 'pending' as const }, summary }
      // 6. alpont: a laikus változatba a tanács alapból, a lefolyás / megjegyzés / egyéb csak a kapcsolóval vagy egyenként engedve
      // B-056: a tájékoztató a lezárással ténylegesen lefoglalt / megtartott időpontot írja következőnek
      const { cands, lay } = layFor(rec, suggestList.value.filter(g => g.book).map(g => g.book!))
      const full = { ...rec, patientInfo: { text: lay, status: 'draft' as const, ...(cands.length ? { lay: { cands, gen: lay } } : {}) } }
      db.value.records.push(full)
      const saved = db.value.records[db.value.records.length - 1]!
      // v2.26a 8. pont 6.: a Jelentés a jóváhagyáskor (a mostani tételekből) rögzül; a tétel diagnózisa a tételen is; hiányzó diagnózis → Teendők (4a.)
      const rr = reportLive.value
      saved.report = saveReport(rr, finNow.value, by)
      saved.report.rows.forEach((row, k) => { const it = saved.items?.find(v => v.tooth === row.tooth && v.typeId === rr[k]!.typeId && v.state === 'done'); if (!it) return; row.itemId = it.id; const d = itemDiag(rr[k]!); if (d) it.diag = d })
      // v2.12b 2. pont: a parodontális státusz a kezeléssel együtt a kartonra kerül (részletes adat, diagram)
      const pe = usePerioStore(); if (pe.patientId === x.patientId && pe.hasData && pick?.perio !== false) pe.commit({ recordId: recId, doctorId: x.doctorId, date: x.date })
      const ch = infoChannels(patient.value)
      if (pick?.info && ch.length && saved.patientInfo) {
        // v2.12 1. pont: a záró összesítőben bepipált tájékoztató – az orvos a lezárással jóváhagyja, kiküldés (demó: szimulált, valós SMS / e-mail nincs)
        // v2.13 10. pont C: a záró összesítőben a laikus e-mail szövege látszik és szerkeszthető – a Mentés egyben jóváhagyás és küldés (csak e-mailben)
        const now = new Date().toISOString(), by = db.value.doctors.find(d => d.id === x.doctorId)?.name || ''
        const edited = x.infoEdit !== undefined && x.infoEdit.trim() !== saved.patientInfo.text.trim()
        Object.assign(saved.patientInfo, { text: withAiFooter(edited ? x.infoEdit! : saved.patientInfo.text), status: 'sent', approvedBy: by, approvedAt: today(), sentAt: today(), channels: ch, ...(edited ? { edited: true } : {}) })
        saved.patientInfo.log = [...(saved.patientInfo.log || []), { at: now, by, what: `a záró összesítőben jóváhagyva és elküldve (${ch.join(', ')}${edited ? '; a szöveg módosítva' : ''}; demó: szimulált küldés)` }]
        infoSent = ch; infoText = saved.patientInfo.text
      } else {
        // v2.4 10. pont: jóváhagyási feladat csak akkor keletkezik, ha a páciens e-mailes értesítést kér
        if (x.infoEdit !== undefined && saved.patientInfo && x.infoEdit.trim() !== saved.patientInfo.text.trim()) { saved.patientInfo.text = x.infoEdit; saved.patientInfo.edited = true }
        infoQueued = queueInfo(db.value, saved)
      }
      // v2.12 1. pont: a ki nem pipált recall – a kontroll-meghívó erre a kezelésre nem kell („nem szükséges”, visszavonható a Kontrollok között)
      if (pick) Object.entries(pick.recall).forEach(([typeId, on]) => { if (!on) db.value.recallSnoozes.push({ id: uid(), patientId: x.patientId, typeId, last: x.date, until: null, reason: 'a kezelés lezárásakor kihagyva', date: today() }) })
    }
    db.value.consents.forEach(c => { if (c.sessKey === x.key) { c.recordId = recId; c.sessKey = null } })
    db.value.attachments.forEach(a => { if (a.sessKey === x.key) { a.recordId = recId; a.sessKey = null } })
    const warns: { level: 'err' | 'warn'; text: string }[] = []
    db.value.items.forEach(it => {
      if (it.stock < 0 && before[it.id] !== it.stock) warns.push({ level: 'err', text: `${it.name}: a készlet mínuszba ment (${it.stock} ${it.unit}). Készlet-eltérés van, leltár indokolt.` })
      else if (it.stock < it.target * 0.1 && before[it.id]! >= it.target * 0.1) warns.push({ level: 'warn', text: `${it.name}: a készlet 10% alá csökkent (${it.stock} / ${it.target} ${it.unit}). Rendeld meg!` })
    })
    // a kezelés után felajánlott fogállapot (tömés után tömött, húzás után hiányzik…)
    const pontics = new Set(itemParse.value.done.flatMap(p => ((p.range?.length || 0) > 2 ? ponticOf(p) : []))) // v2.22 3. pont: a pótolt fog hídtag, nem korona
    // B-157: a javaslat csak a mentett (elvégzett) tételekből, fogonként – nem a kijelölt fogak × műveletek kitöltéséből (a törölt tétel nem kerül bele)
    const statusOffer = statusOfferOf(common.items, db.value.types, pontics)
    // javasolt további kezelések: asszisztensi teendőlista (12. pont); a most elvégzett tételek lezárják a korábbi javaslatot
    let booked = 0, kept = 0
    const closeAppts: string[] = []
    suggestList.value.forEach(g => {
      const n = sugs.add({ patientId: x.patientId, recordId: recId, doctorId: x.doctorId, tooth: g.tooth, typeId: g.typeId, surfaces: g.surfaces, note: g.note, urgency: g.urgency, due: g.due, remindAt: null, callback: false })
      // v2.11c 10. pont 3.: az összefoglalóból elfogadott időpont – lefoglalás a javasolt kezelésre (a program csak elfogadás után foglal)
      if (g.book && n && n.status !== 'booked') {
        const t = db.value.types.find(v => v.id === g.typeId)
        const pat = patient.value
        const a = useAppointmentStore().create({ patientId: x.patientId, doctorId: x.doctorId, date: g.book.date, start: g.book.time, dur: t?.dur || 30, buffer: t?.buffer || 0, typeIds: [g.typeId], note: 'Következő teendő – a kezelési összefoglalóból elfogadva', remind: { sms: !!pat?.remind?.sms, email: !!pat?.remind?.email }, items: [{ tooth: g.tooth, typeId: g.typeId, surfaces: [...g.surfaces], suggestionId: n.id }] })
        sugs.book([n.id], a.id, x.doctorId); booked++; closeAppts.push(a.id)
      } else if (!g.book && n && n.status !== 'booked' && !x.recordId && isNextStep(g)) {
        // B-056: a meglévő jövőbeli időpont lefedi a következő teendőt – nincs új foglalás, a javaslat ahhoz kötődik
        const k = keptFor(g)
        if (k) { sugs.book([n.id], k.id, x.doctorId); kept++; closeAppts.push(k.id) }
      }
    })
    // B-057: a záró összesítőben jóváhagyott (elküldött) tájékoztató mellett a lezárással foglalt / megtartott időpont nem kap külön „Tájékoztató küldése” teendőt.
    // v2.13 10. pont C: a laikus e-mail időpontról már nem szól – a naplóban az áll, hogy az időpontot a lezáráskor egyeztették; a páciens az automatikus emlékeztetőt kapja
    if (infoSent.length && closeAppts.length) {
      const when = [...new Set(closeAppts)].map(id => db.value.appointments.find(a => a.id === id)).filter(a => !!a).map(a => `${fmtDate(a!.date)} ${a!.start}`).join(', ')
      db.value.informs.push({ id: uid(), patientId: x.patientId, appointmentIds: [...new Set(closeAppts)], at: new Date().toISOString(), kind: 'sent', channel: 'személyesen, a kezelés lezárásakor', text: `Az időpont a kezelés lezárásakor egyeztetve: ${when}. (A kezelési összefoglaló e-mailje időpontot nem tartalmaz; a páciens 3 munkanappal előtte emlékeztetőt kap.)` })
    }
    void infoText
    sugs.completeFor(x.patientId, x.appointmentId, done.map(i => ({ tooth: i.tooth, typeId: i.typeId })))
    // diktált fogállapot-változás: rögzítés a státuszba, a kezelés napjával (4. pont)
    // v2.12c 11. pont 4.: a záró összesítőben kivett „Státusz” sor nem kerül a kartonra
    const chg = pick?.status === false ? [] : statusChanges.value
    if (chg.length) { const m: Record<string, string[]> = {}; chg.forEach(c => { m[c.tooth] = c.to }); patients.addStatus(x.patientId, m, 'Diktálásból rögzítve', 'dictation') }
    if (x.ownDraft) db.value.drafts = db.value.drafts.filter(d => d.sess !== x.key); else dropDraft(x.patientId, x.appointmentId)
    // v2.4 6. pont: a tanult szabályok használata (mérhetőség); v2.4 15. pont: rövidítések használata, frissítési javaslat, ajánlás
    const d = dictStore()
    // v2.5 4. pont 4.: mérés – hányszor futott le egy tanult szabály, és hányszor kellett utána mégis javítani (visszavonás, eltérő kézi mennyiség)
    const seen = x.seenRules || []
    let ran = 0, fixedAfter = 0
    seen.forEach(id => {
      const pr = d.s.personal.find(p => p.id === id), ir = d.s.interp.find(r => r.id === id)
      const r = pr || ir; if (!r) return
      r.uses = (r.uses || 0) + 1; r.lastUsed = new Date().toISOString(); ran++
      const undone = x.undoRules.includes(id)
      const overridden = !!ir && !!ir.item && ir.qty !== undefined && x.overrides[ir.item] !== undefined && x.overrides[ir.item] !== ir.qty
      if (undone || overridden) { (r as { corrected?: number }).corrected = ((r as { corrected?: number }).corrected || 0) + 1; fixedAfter++ }
      // v2.11b 6. pont 2.: a visszavont (visszajavított) automatikus szó-szabály felfüggesztődik
      if (undone && pr) d.suspend(pr.id)
    })
    if (ran) d.addLog({ source: 'auto', kind: 'tanult-szabaly', raw: '', interpreted: seen.map(id => d.s.personal.find(p => p.id === id)?.from || d.s.interp.find(r => r.id === id)?.from || id).join(' | '), final: `tanult szabály lefutott: ${ran}; utólag javítva: ${fixedAfter}`, recognizer: x.dict.recognizer })
    // v2.5 4. pont 6.: a központi mentés kötegelve, a diktálás mentésekor (a napi írási korlát elfogyásakor csendben kimarad, később újrapróbálja)
    void d.syncLearn()
    const macroNotes: { kind: 'update' | 'recommend' | 'pkg'; text: string; data: unknown }[] = []
    macroHits.value.forEach(h => {
      const m = d.s.macros.find(v => v.id === h.macroId); if (!m) return
      m.uses = (m.uses || 0) + 1; m.lastUsed = new Date().toISOString()
      // v2.4 15. pont 11.: a rövidítés használata a javítási naplóba kerül (lefutott; módosítani kellett-e)
      const changed = m.lines.filter(l => l.kind === 'mat' && x.overrides[l.id] !== undefined && x.overrides[l.id] !== (l.qty || 1)).map(l => l.id)
      d.addLog({ source: 'auto', kind: 'rovidites', raw: '', interpreted: m.name, final: `rövidítés lefutott: ${m.name}${changed.length ? ' – módosítva: ' + changed.join(', ') : ''}`, recognizer: x.dict.recognizer })
      m.lines.filter(l => l.kind === 'mat').forEach(l => {
        const o = x.overrides[l.id]; if (o === undefined || o === (l.qty || 1)) return
        const k = `${l.id}:${o}`; m.mods = { ...(m.mods || {}), [k]: (m.mods?.[k] || 0) + 1 }
        if (m.mods[k]! >= 3) macroNotes.push({ kind: 'update', text: `A(z) „${m.name}” rövidítésben a(z) ${lineName(l)} mennyiségét már ${m.mods[k]}× ugyanígy módosítottad (${o}). Frissítsem az alapértéket?`, data: { macroId: m.id, item: l.id, qty: o } })
      })
    })
    // v2.7d (9. alpont): a kezelési csomag előtöltött anyagának rendszeres (3 azonos) módosítása → a csomag alapértékének frissítési javaslata
    if (!x.recordId) countPkgMods(db.value, pkgModCandidates(db.value, items.value, rows.value)).forEach(n => macroNotes.push({ kind: 'pkg', text: n.text, data: n.data }))
    const sig = comboSig(typeIds, mats.map(m => m.item))
    if (typeIds.length + mats.length >= 2 && !macroHits.value.length) {
      d.s.combos.push({ sig, at: new Date().toISOString() }); if (d.s.combos.length > 400) d.s.combos.splice(0, d.s.combos.length - 400)
      if (shouldRecommend(d.s.combos, sig, d.s.macros, d.s.dismissedCombos)) macroNotes.push({ kind: 'recommend', text: 'Gyakran diktálod ezt a csoportot – rövidítést készítsek belőle?', data: { sig, typeIds, mats: mats.map(m => ({ item: m.item, qty: m.qty })) } })
    }
    const nSug = suggestList.value.length
    const pid = x.patientId
    s.value = null
    resetParse()
    return { warns, statusOffer, proRegen, patientId: pid, recordId: recId, hasInfo: !x.recordId && !infoQueued && !infoSent.length, infoQueued, infoSent, stockSkipped: skipped.length, statusChanged: chg.length, suggested: nSug, booked, kept, macroNotes }
  }

  /* ---------- fogazati státusz felvétele diktálással (2.2.6) ---------- */
  function setMode(m: 'treat' | 'status') { if (s.value) s.value.mode = m }
  function setStatusText(v: string, delay = 250) {
    if (!s.value) return
    s.value.statusText = v
    if (sTimer) clearTimeout(sTimer)
    sTimer = setTimeout(() => { statusParsed.value = analyzeStatus(preprocess(s.value?.statusText || '', { personal: dictStore().s.personal }).text, db.value.settings.statusDict, dentition.value) }, delay)
  }
  const statusDraft = computed<Record<string, string[]>>(() => ({ ...statusParsed.value.teeth, ...(s.value?.statusEdits || {}) }))
  function setToothStatus(n: number, states: string[]) { if (s.value) s.value.statusEdits[n] = states }
  /** ellentmondás a korábbi adatokkal → ellenőrizendő */
  const statusConflicts = computed(() => {
    const out: Record<string, string> = {}
    if (!s.value) return out
    const recs = db.value.records.filter(r => r.patientId === s.value!.patientId)
    Object.entries(statusDraft.value).forEach(([n, st]) => {
      const tr = recs.filter(r => r.teeth.includes(Number(n)))
      if (st.includes('hianyzik') && tr.length && !tr.some(r => r.typeIds.includes('huzas'))) out[n] = `${toothLabel(Number(n))}: hiányzónak diktálva, de korábbi kezelés szerepel rajta`
      if (st.includes('ep') && tr.some(r => r.typeIds.some(t => ['tomes', 'gyoker', 'korona'].includes(t)))) out[n] = `${toothLabel(Number(n))}: épnek diktálva, de korábban kezelték`
      if (statusParsed.value.offDentition.includes(Number(n))) out[n] = `${toothLabel(Number(n))}: nem a beállított fogazathoz tartozik`
    })
    return out
  })
  function approveStatus() {
    const x = s.value; if (!x) return false
    if (!Object.keys(statusDraft.value).length) return false
    patients.addStatus(x.patientId, statusDraft.value, statusParsed.value.unparsed.length ? 'Nem értelmezett: ' + statusParsed.value.unparsed.join('; ') : '')
    x.statusText = ''; x.statusEdits = {}; statusParsed.value = { teeth: {}, unparsed: [], offDentition: [] }; x.mode = 'treat'
    return true
  }
  function discardStatus() {
    const x = s.value; if (!x) return
    x.statusText = ''; x.statusEdits = {}; statusParsed.value = { teeth: {}, unparsed: [], offDentition: [] }; x.mode = 'treat'
  }

  const isDoneAppt = (id: string) => !!recordForAppt(db.value, id)
  /* ---------- v2.4 8. pont: a tervezett tételek jelölése (elvégezve / még nincs rögzítve / nem történt meg) ---------- */
  // v2.7d (7. alpont): a jelölés a tételek állapotából számolódik, így a sáv és a tétellista mindig egyezik
  // v2.16 (B-082): a még nem elvégzett státuszfelvétel-feladatnál a rögzített (vázlat) fogállapotok száma – a sáv „fogállapot rögzítve – N fog, megerősítésre vár”
  const planMarksNow = computed(() => {
    if (!s.value) return []
    const rec = statusChanges.value.length
    return taskMarks(db.value, s.value.planItems, items.value, s.value.notDone).map(m => (m.state === 'missing' && rec && kindOfType(m.typeId) === 'status' ? { ...m, rec } : m))
  })
  function setNotDone(key: string, note: string | null) { const x = s.value; if (!x) return; if (note === null) delete x.notDone[key]; else { x.notDone[key] = note; if (x.itemState[key] === 'done') delete x.itemState[key] } }
  const acceptPkg = (d: { typeId: string; item: string; qty: number }) => acceptPkgUpdate(db.value, d)
  /** v2.4 6. pont: a „Nem ezt mondtam” javításából automatikusan szabály (a javítás maga a jóváhagyás) */
  function learnFromCorrection(orig: string, fixed: string): { n: number; conflicts: string[]; sug: number; auto: number } {
    const d = dictStore(), conflicts: string[] = []
    let n = 0, sug = 0, auto = 0
    correctionPairs(orig, fixed).forEach(([a, b]) => {
      // v2.5 4. pont 4.: ha a javított szó egy most lefutott tanult szabály eredménye, a szabály „utólag javítva” számlálója nő
      const hit = d.s.personal.find(p => (s.value?.seenRules || []).includes(p.id) && norm(p.to) === norm(a))
      // v2.11b 6. pont 2.: az automatikus szabály visszajavítása – a szabály felfüggesztődik
      if (hit) { hit.corrected = (hit.corrected || 0) + 1; d.suspend(hit.id) }
      const cat = guessCat(b, { typeWords: db.value.types.map(t => norm(t.name).split(' ')[0]!), itemWords: db.value.items.map(i => norm(i.name).split(' ')[0]!) })
      const r = d.learn(a, b, { scope: scopeOf(cat), cat, source: 'javitas' })
      if (r) { n++; if (r.rule.stage === 'auto') auto++; else sug++; if (r.conflict) conflicts.push(`„${a}”: korábban „${r.conflict}”, most „${b}”`) }
    })
    return { n, conflicts, sug, auto }
  }

  return {
    s, parsed, statusParsed, patient, dentition, active, report, reportLive, finNow, refreshReport, setFin, pickReport, bnoSaid,
    startFromAppointment, startFromSuggestion, startNew, editRecord, setText, applyParse, toggleTooth, focus, toggleType,
    items, doneItems, itemTotal, planAsks, answerPlanAsk, setItemState, removeItem, addItem, undoRemove, lastRemoved, routeTail, answerPerioAsk, lastRoute, statusSketch, dropRest, dictRest, itemParse, suggestList, addSuggestion, removeSuggestion, setSuggestion, statusChanges, setStatusChange, sideConflicts, confirmConflict, dictStatus,
    asks, askBlock, answerAsk, acceptAsks, askAgain, heldKeys, notUnderstood, netLines, rowsWarn, inferredMarks, inferLine, undoInfer,
    ambHits, ambQuestions, ambMarked, ambOpen, answerAmb, lifeNotes, lifeOpen, acceptLife, answerLoose, sugSlot, isNextStep,
    surfaces, toggleSurface, needsSurface, missingSurface, extendedTeeth, offDentition,
    planKinds, recordedKinds, visitNow, visitDiff, setVisitKinds, setView, autoConfirmVisit, pkgSug, addPkg, addAllPkg, pkgOfferMute, mutePkg, summaryLines, sumDevs, proSrc, proCheck, proNeedsAi, runProSum, proPending, flushPro, proDelay, setProDelay, proTimerOn, proSources, setProText, resetProText, setInfoEdit, reqMissing, reqLine, dismissReq, fillReq, shadeAsks, answerShadeAsk, matShade, itemShade, diagHits, anesthLines, infoLines, sumAct, setSumLayDev, runSumAi, freeStmts, freeLines, sumUndo, sumUndoDel, setSumLayFree, forceLay, layFree, sumNeedsAi, sumDiag, conflicts, lineConf, nextSlots, acceptSlot, corrs,
    rows, toReview, rowsReview, rowAsk, flags, pendingFlags, resolveFlag, swapTooth, pipe, toothQs, pendingToothQs, answerTooth, promptText, runAi, setChecked, setQty, resetQty, addMaterial, fee, lotPreview, lotAsks, confirmExpired, startExpired, cost, consents,
    attachments, upload, cancel, discard, hasUnsaved, approve, precheck, closing, finishDictation, confirmRow, saveDraft, restored, draftOf, dropDraft,
    setMode, setStatusText, statusDraft, setToothStatus, statusConflicts, approveStatus, discardStatus, isDoneAppt,
    // v2.4
    aiSoft, takeAiSoft, macroHits, macroConflicts, setMacroSource, macroOf, macroQuestions, lineOmitted, lineName, setMacroTooth, setMacroOmit, restoreMacroLine, learnedApplied, interpApplied, undoLearned, planMarksNow, setNotDone, learnFromCorrection,
    // v2.7d
    pendingPlan, acceptPkg,
    // v2.19b
    negated, negatedView, inferred,
  }
})

<script setup lang="ts">
// Időpont-emlékeztető előnézete (v2.13 10–11. pont, demó): az emlékeztető automatikus – 3 munkanappal a kezelés előtt 10:00-kor, időpontonként egyszer.
// Kézi küldés és „NEM” válaszos lemondás nincs (lemondás telefonon). A szöveg csak időpontot tartalmaz (cégnév, dátum, idő, orvos, lemondás módja),
// a kezelés nevét nem. Az SMS-előnézetben a karakter- és a szegmensszám látszik. Demó: valódi SMS / e-mail nem megy ki.
import { useDataStore } from '~/stores/data'
import { useAppointmentStore } from '~/stores/appointment'
import { useUiStore } from '~/stores/ui'
import { fillRemind, reminderLine, reminderState, smsCountText, smsSegments } from '~/utils/v213b'

const props = defineProps<{ id: string }>()
const data = useDataStore()
const ap = useAppointmentStore()
const ui = useUiStore()
const db = computed(() => data.db)
const a = computed(() => ap.byId(props.id)!)
const p = computed(() => db.value.patients.find(x => x.id === a.value.patientId)!)
const n = computed(() => db.value.settings.notify)
const st = computed(() => reminderState(db.value, a.value))
const text = computed(() => fillRemind(db.value, n.value.smsTpl, a.value))
const seg = computed(() => smsSegments(text.value))
</script>

<template>
  <ModalShell :title="`Emlékeztető – ${p.name}`" wide>
    <div class="hint">
      {{ reminderLine(st) }} <span class="badge" :class="st.cls">{{ st.label }}</span>
      <div class="small muted" style="margin-top:4px">Automatikus: 3 munkanappal a kezelés előtt 10:00-kor (hétvége és munkaszüneti nap kimarad). Lemondás telefonon. Demó: valódi SMS / e-mail nem megy ki, az esedékes emlékeztető az alkalmazás megnyitásakor „kiküldve” jelölést kap.</div>
    </div>
    <div class="grid2">
      <div v-if="st.ch.includes('SMS') || p.remind?.sms">
        <label class="f">📱 SMS – {{ p.phone || 'nincs telefonszám' }}</label>
        <div class="sms" data-test="sms-elonezet">{{ text }}</div>
        <div class="small" :style="seg.level === 'over' ? 'color:var(--red)' : ''" data-test="sms-szegmens">{{ smsCountText(seg) }}</div>
      </div>
      <div v-else class="muted">SMS-értesítést nem kér.</div>
      <div v-if="st.ch.includes('e-mail') || p.remind?.email">
        <label class="f">✉ E-mail – {{ p.email || 'nincs e-mail-cím' }}</label>
        <div class="mail"><b>{{ fillRemind(db, n.mailSubj, a) }}</b><hr><span style="white-space:pre-line">{{ text }}</span></div>
      </div>
      <div v-else class="muted">E-mail-értesítést nem kér.</div>
    </div>
    <div v-if="a.cancelSignal" class="warn" style="margin-top:10px">Korábbi „NEM” válasz (a v2.13 óta a lemondás csak telefonon): „{{ a.cancelSignal.text }}” <button class="btn sm" @click="ap.clearSignal(a.id)">Jelzés törlése</button></div>
    <template #foot>
      <div class="spacer" />
      <button class="btn" @click="ui.close()">Bezárás</button>
    </template>
  </ModalShell>
</template>

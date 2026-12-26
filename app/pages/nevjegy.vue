<script setup lang="ts">
// Névjegy: a program verziója és a specifikáció, amely alapján készült
import { APP_LABEL, RELEASE_SHORT, SPEC } from '~/utils/meta'
const ua = ref('')
const speech = ref(false)
onMounted(() => { ua.value = navigator.userAgent; speech.value = !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) })
</script>

<template>
  <div>
    <div class="pagehead"><NuxtLink to="/beallitasok" class="btn">‹ Beállítások</NuxtLink><h1>Névjegy</h1></div>
    <div class="card" style="border-top:5px solid var(--green)">
      <div class="row" style="gap:16px;margin-bottom:14px">
        <img src="/logo.svg" alt="" style="width:64px;height:64px;border-radius:18px">
        <div><div style="font-size:30px;font-weight:800;color:var(--slate)">Mol<b style="color:var(--green)">io</b></div><div class="muted">{{ APP_LABEL }}</div></div>
      </div>
      <VersionBlock style="margin-bottom:14px" />
      <div class="kv">
        <div>Specifikáció</div><div><b>{{ SPEC.title }}</b><br><span class="muted">{{ SPEC.name }} – {{ SPEC.version }}, utolsó módosítás: {{ SPEC.date }}</span></div>
        <div>Név</div><div>Molio = <i>molar</i> (őrlőfog) + IO</div>
        <div>Mintacég</div><div>Cooldent Kft. (kitalált) – egy telephely, egy rendelő, két fogorvos</div>
        <div>Adattárolás</div><div>A böngésző saját tárolójában (IndexedDB), csak ezen az eszközön. Szerver és adatbázis nincs.</div>
        <div>Diktálás</div><div>Pontos felismerés a Cloudflare Workers AI Whisper-modelljével (szakszó-listával), élő előnézet a böngésző beszédfelismerőjével, tartalékként a böngésző saját felismerője; szleng-szótár, hasonlóság szerinti egyeztetés és szabályalapú értelmezés. A böngésző felismerője: <b :style="speech ? 'color:var(--green)' : 'color:var(--red)'">{{ speech ? 'elérhető' : 'nem érhető el – a szöveg gépelhető' }}</b></div>
        <div>AI</div><div>Kísérleti AI-értelmezés a diktálásnál kapcsolóval (Cloudflare Workers AI nyelvi modell, kulcs nélkül, napi kerettel); a hangfelvétel nem tárolódik.</div>
      </div>
    </div>
    <div class="card">
      <h2>A demó hatóköre (demó {{ RELEASE_SHORT }}, specifikáció {{ SPEC.version }})</h2>
      <ul style="line-height:1.8;margin:0;padding-left:20px">
        <li><b>Recepció:</b> betegnyilvántartás, két fogorvos naptára (napi, heti, havi nézet), ráhagyási sávok, emlékeztetők előnézete és szimulált küldése, meg nem jelenési kockázat.</li>
        <li><b>Kezelés:</b> diktálás, fogszám (FDI, „tizenhatos”, „jobb felső hatos”, tejfogak), fogfelszínek és bővítés kezelés közben, anyagjavaslat, díj a felszínek szerint, ívelt röntgenszerű fogtérkép, fogazati státusz diktálással, csatolmányok, PDF ügyfélkarton.</li>
        <li><b>Raktár:</b> készlet, automatikus levonás, 60 napos előrejelzés, rendelési határidő, bevételezés egységárral és <b>gördülő átlagárral</b>, gyártási szám (LOT) és lejárat, kiadás lejárat szerint, <b>rendelési javaslat</b> (a rendelést munkatárs adja le), implantátum-nyomonkövetés és LOT-keresés visszahíváshoz.</li>
        <li><b>Új a 2.0-ban:</b> digitális beleegyező nyilatkozat tableten aláírva (PDF a kartonba), közérthető páciens-tájékoztató orvosi jóváhagyással, kontroll-meghívók (recall), sterilizációs napló, EESZT-jelentés és számla előkészítése (szemléltetés), letölthető felhasználói kézikönyv.</li>
        <li><b>Új a v2.1 specifikációban:</b> több fog és több művelet egy kezelési alkalomban (kezelési tételek), a diktált fogállapot frissíti a fogtérképet, javasolt kezelések követése („időpontot kell egyeztetni” lista), kontroll-emlékeztetők sablonüzenettel, a „NEM” válasz az időpont-emlékeztetőre, raktári szűrők és megrendelés-követés, a páciens Kezelések almenüje a jövőbeli időpontokkal, diktálás-időkorlát (30 mp) a demóban.</li>
        <li><b>Új a v2.2 specifikációban:</b> figyelmeztetés a páciens meglévő időpontjairól foglaláskor, időpont törlése 30 napos visszaállítással, tételek áthelyezése és időpontok összevonása, verziójelzés és „Frissítés keresése”, a diktálás azonnali feldolgozása előnézettel és ⚠-megerősítéssel (piszkozat 7 napig), kötelező kezelő orvos, a javasolt kezelés forrásvizitje és több tétel egy időponton részleges ütemezéssel, tájékoztató üzenet rögzített időponthoz és egységes Teendők menü.</li>
        <li><b>Új a v2.3 specifikációban:</b> a diktálás pontosítása (szerveroldali Whisper-felismerés szakszó-listával, élő előnézet, felvétel- és hangerőjelző, zajszűrés, kitaláció-szűrő), diktálási alapszótár és ismeretlen kifejezések gyűjtése, hasonlóság szerinti egyeztetés, az előjegyzett kezelés és a fogtérkép felhasználása az ellenőrzésben, javítási napló és „Nem ezt mondtam” jelzés tanuló szabályokkal, „Diktálás betanítása” és személyes javítások, kísérleti AI-értelmezés, automatikus pontosságmérés kiadás előtt, csatornaválasztó gombok a tájékoztató- és emlékeztető-küldésben, a fogállapot-szótár a Kódtáblák alatt, foglalási időtartam- és közeli időpont-javítások (B-006, B-007), új verzió felugró ablak a main ágon.</li>
        <li><b>Új a v2.4 specifikációban:</b> egyszerű, rögzített beállítású diktálás a fogorvosnak, automatikus váltás a böngésző szövegére, ha a pontos felismerés nem ad használható szöveget, „Mai feladat” összefoglaló a diktálás gomb mellett, a diktálás ellenőrzése a „Diktálás és jegyzet” részben, csak a kockázatos eltérés kérdez, öntanuló javítások központi mentéssel, személyes rövidítések, érthetőbb „Diktálás betanítása”, hálózat nélkül a diktálás nem indul, ütköző időpontok egymás mellett és „Időpont-ütközés” teendő (B-010), összevonás azonos időpontnál (B-011), törlés a szerkesztő ablakban és a Kezelések során (B-012), a tájékoztató orvosi jóváhagyása a Teendők között Archívummal, beosztáskezelő a Klinika alatt (a foglalás a beosztáshoz kötve), a fejléc rendelői adatsora kikerült.</li>
        <li><b>Új a v2.5 specifikációban:</b> a main ágon az oldal nem frissül magától – az új verziót mindig a felugró ablak jelzi (B-008); „Diktálás betanítása – lépésről lépésre” a Súgóban, „Hogyan használd?” útmutató és döntési kérdés a betanításnál; rendelő, váróterem törlése és inaktiválása; az értelmezési javítások tanulása és mérése („Korábbi javításod alapján”); rács elrendezésű alaprajz átfedés nélkül (B-015).</li>
        <li><b>Új a v2.6 specifikációban:</b> pontosabb diktálás – a program a két felismerő közül azt a szöveget használja, amelyikből több fogászati adatot ért meg; a felismerő megkapja a mai tervezett kezelés, fog és anyagok nevét; a „Fok 36” fogszám előtt „Fog”-nak értendő; csak a rendeléshez kapcsolódó beszéd kerül feldolgozásra (a páciens panasza és az orvos tanácsa megmarad, a magánbeszélgetés nem mentődik); a csomagból el nem hangzott anyag „Hozzáadom” javaslat (nem vonódik le magától); kötött szerkezetű kezelési összefoglaló a jóváhagyott tételekből, jelölt AI-javaslattal a szokásostól eltérő anyagfelhasználásra; a hangerőjelzés a csendre nem ír „halk”-at (B-021), milliliter = ml (B-022).</li>
        <li><b>Új a v2.7 specifikációban:</b> kezelés indításakor a tervezett tételek, fogak és anyagok előre kitöltve (a készlet csak mentéskor csökken); a „fog 36” alak is érthető; ha egy rövidítés és egy tétel neve egyezik, a program rákérdez.</li>
        <li><b>Új a v2.8 specifikációban:</b> ha a két felismerő más fogszámot hall, a program rákérdez („Melyik fog: 26 vagy 25?”); pasztell színek a kezelés részeinél; pontosabb választás a két felismerő szövege között.</li>
        <li><b>Új a v2.9 specifikációban:</b> ha a pontos felismerés hibázik, a böngésző felismerője veszi át, és a program közli a hiba okát.</li>
        <li><b>Új a v2.10 specifikációban:</b> új diktálható kezelések (röntgen, varratszedés, konzultáció, lenyomat stb.), kezelési összefoglaló sablonos tényrésszel és jelölt mondatokkal, a páciensnek szóló érthető változat, következő teendő időpont-javaslattal.</li>
        <li><b>Új a v2.11 specifikációban:</b> életszerűségi ellenőrzés (pl. a korhoz nem illő tétel), fogtartomány és híd, állapot kezelés közben, a program tanul a javításokból, a korábbi kezelés és a gyógyszer-figyelmeztetés látszik, több diktálás összefűzhető.</li>
        <li><b>Új a v2.12 specifikációban:</b> záró összesítő mentéskor egy Lezárás gombbal, parodontális státusz diktálással, kevesebb szöveg (ⓘ jelek), Fog-panel a kezelésnél, + Tétel és törlés visszavonással, tömör „Mai páciensek” lista.</li>
        <li><b>Új a v2.13 specifikációban:</b> az AI által készült szöveg jelölve van, és csak jóváhagyás után kerül a kartonba; SMS- és e-mail-értesítési kapcsolók, időpont-emlékeztető. A program nem diagnosztizál és nem javasol kezelést.</li>
        <li><b>Új a v2.14 specifikációban:</b> egy diktálásban kezelés, státusz és paró is mondható; a törlés visszavonható; a páciensnek küldött szöveg a pácienst szólítja meg. A program nem diagnosztizál és nem javasol kezelést.</li>
        <li><b>Új a v2.15 specifikációban:</b> a diktált fogállapot nem lesz kezelés; a fog nélkül tervezett tömés a diktált foggal töltődik ki.</li>
        <li><b>Új a v2.16 specifikációban:</b> Státuszfelvétel tétel csak kérésre keletkezik; a váltószavak nem kerülnek a szövegbe.</li>
        <li><b>Új a v2.17 specifikációban:</b> a diktált fogszín a kezelt fogra kerül; egysoros lelet; éles, kereshető karton-PDF.</li>
        <li><b>Új a v2.18 specifikációban:</b> az ismételten diktált fogállapot is rögzül; az AI-összefoglaló magától frissül.</li>
        <li><b>Új a v2.19 specifikációban:</b> 117 tételes díjlista, kereshető kezelésválasztó; a program érti a tagadást, a felsorolt fogakat és az önjavítást.</li>
        <li><b>Új a v2.20 specifikációban:</b> az ismeretlen anyagot a program jelzi és felveszi; a kompozit színe a fogszínt követi.</li>
        <li><b>Új a v2.21 specifikációban:</b> a kimondott anyag megerősítés nélkül bekerül; kevesebb fölösleges kérdés.</li>
        <li><b>Új a v2.22 specifikációban:</b> a híd pótolt foga magától a hídhoz tartozik; egy mondatban több fogszín is mondható.</li>
        <li><b>Új a v2.23 specifikációban:</b> javítások a következő ülésre mondott kezelésnél, a hídnál és a varratoknál.</li>
        <li><b>Új a v2.24 specifikációban:</b> lejárt tételből nincs automatikus levonás; előre jelzett lejárat és selejtezés.</li>
        <li><b>Új a v2.25 specifikációban:</b> a diktálás utáni kérdések egy helyen; a megválaszolatlan tétel „Tisztázandó” marad.</li>
        <li><b>Új a v2.26 specifikációban:</b> Jelentés fül; a nem értett részre a program javaslatot kérdez meg, magától nem javít.</li>
        <li><b>Új a v2.27 specifikációban:</b> ami elhangzott, de nem került be, a „Nem értettem” sorban látszik; pontosabb fogszám-értelmezés.</li>
        <li><b>Új a v2.28 specifikációban:</b> a Kezelés „Mégse” gombja külön „Törlés” és „Kilépés, piszkozat marad” választást ad; bölcsességfognál rákérdez a fogra és a fokozatra.</li>
        <li><b>Új a v2.29 módosítási gyűjtőben:</b> bölcsességfog-eltávolításnál nem illő fogszámra rákérdez; az AI-tájékoztatóból a „Részletek” link a Súgó „AI a Molióban” részét nyitja meg; a Teendők tetején „Mire figyelj ma” mutatja a nap fontos jelzéseit.</li>
        <li><b>Nem része:</b> bejelentkezés és szerepkörök, drag-and-drop foglalás, check-in és váróterem, valódi SMS/e-mail küldés, valódi EESZT-beküldés és számlakiállítás, kéz nélküli diktálás és hangparancsok (12. pont: csak a végleges változatban).</li>
      </ul>
    </div>
    <div class="card">
      <h2>Ajánlott böngészők</h2>
      <p style="margin-top:0;line-height:1.6">Asztali gépen Chrome vagy Edge (Windows), Safari vagy Chrome (macOS); iPhone-on és iPaden Safari; Androidon Chrome. Firefoxban a beépített beszédfelismerés nem érhető el, ott a szöveg gépelhető. Telepíthető alkalmazásként is: iPhone/iPad Safari → Megosztás → Főképernyőhöz adás; Android/asztali Chrome → Alkalmazás telepítése.</p>
      <p class="small muted" style="margin:0;word-break:break-all">{{ ua }}</p>
    </div>
  </div>
</template>

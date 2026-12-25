# Bevezetés

A Molio fogorvosi rendelőkezelő program. Célja, hogy a fogorvosnak és az asszisztensnek minél kevesebbet kelljen adminisztrálnia: a kezelést az orvos diktálja, a program pedig kitölti a kartont, levonja a felhasznált anyagokat a raktárból, és előkészíti a papírmunkát (nyilatkozat, tájékoztató, számla, jelentések).

> Ez a kézikönyv a bemutató (demó) verzióhoz készült. A demóban csak kitalált adatot rögzíts. Ahol egy funkció a demóban csak szemléltetés (például az EESZT-beküldés vagy a számlakiállítás), azt a kézikönyv külön jelzi.

## A demó és a végleges program

- A demó a böngészőben fut, szerver és adatbázis nélkül. Az adatok **csak azon az eszközön és abban a böngészőben** maradnak meg, ahol rögzítetted őket. Másik gépen vagy telefonon a demó a saját mintaadataival indul.
- A demó a kitalált **Cooldent Kft.** adataival indul: egy telephely, egy rendelő, két fogorvos (Dr. Csempesz és Dr. Oláh), tíz minta-páciens.
- A diktálás a böngésző beépített magyar beszédfelismerését használja, és szabályok alapján tölti ki a mezőket. **(v2.13)** Néhány funkció mesterséges intelligenciát (AI-t) is használ – lásd az **AI a Molióban** fejezetet.
- A mintaadatok a **Beállítások → Klinika → Visszaállítás alaphelyzetbe** gombbal bármikor visszaállíthatók.
- **(v2.4)** A bemutató a látogatás idejét és az IP-címet naplózza; erre a demó sávja és a kezelés képernyő is figyelmeztet.

## Ajánlott eszközök és böngészők

- **Windows:** Chrome vagy Edge.
- **Mac:** Safari vagy Chrome.
- **iPhone, iPad:** Safari.
- **Android telefon és tablet:** Chrome.

Firefoxban a beépített beszédfelismerés nem érhető el, ott a kezelés leírása begépelhető.

A Molio alkalmazásként is telepíthető. iPhone-on és iPaden: Safari → Megosztás → Főképernyőhöz adás. Androidon és asztali Chrome-ban: menü → Alkalmazás telepítése. **(v2.19)** Új kiadás után a következő betöltéskor már az új verzió fut. Ha a program nyitva van, az **Új verzió érhető el** jelzés jelenik meg, és egy kattintással frissíthető; nem mentett kezelés közben magától nem frissül. Az adatok megmaradnak.

# A felület

A felső menüsor (telefonon az alsó sáv) a fő részeket nyitja meg: **Naptár, Páciensek, Kezelés, Teendők, Raktár, Sterilizálás, Beállítások**.

**Súgó és kézikönyv (v2.4):** a fejléc rendelői adatsora (cím, telefon, rendelési idő, Súgó link) megszűnt. A Súgó a **Beállítások** lap tetején lévő **? Súgó és kézikönyv** sorból nyílik (innen tölthető le a PDF-kézikönyv is); a lap alján a **Felhasználói kézikönyv (PDF)** link is ide vezet.


- **(v2.12)** A zöld **demó sáv** csak az első indításkor jelenik meg, és emlékeztet, hogy az adatok csak ezen az eszközön tárolódnak; az **OK** után a fejlécben egy kis **Demó** jelvény marad (rákattintva a tájékoztató újra megnyílik).
- **(v2.12)** Ha a raktárban valamit sürgősen meg kell rendelni, a **Raktár** menüponton számjelvény mutatja, hány tétel vár; a **Teendők** menüponton is számjelvény látszik. A menü alatti narancssárga sáv megszűnt.
- Ha folyamatban van egy kezelés, a Kezelés menüpont mellett rózsaszín pötty látszik.
- **(v2.4)** A **Teendők** menüpont jelvénye mutatja a kezelendő tételek számát (időpont-ütközések, jóváhagyásra váró tájékoztatók, beosztáson kívüli időpontok, lemondást jelzők); fölé állva látszik a bontás.
- **(v2.12)** Kevesebb szöveg: a hosszabb magyarázatok **ⓘ** jel mögé kerültek – rámutatásra, telefonon koppintásra jelenik meg a rövid súgó. A verzióadatok a **Névjegy** oldalon vannak.
- A legtöbb ablak az Esc billentyűvel vagy a jobb felső × gombbal zárható be.

# Naptár és időpontfoglalás

A naptár a két orvos időpontjait mutatja napi, heti és havi nézetben. Minden kezeléstípusnak saját színe van.

**Beosztás szerinti foglalás (v2.4):** időpont csak akkor foglalható, ha az orvos a beosztása szerint rendel (alapbeállítás: kedd–péntek 10:00–20:00, lásd Beállítások → Klinika → Beosztás). A beosztáson kívüli sáv a naptárban csíkozott, nem kattintható; fölé állva látszik az ok. Ha a foglalás (a kezelés és a ráhagyás együtt) a rendelési időn kívülre esne, a foglalás ablaka figyelmeztet, és gombként felkínálja a **legközelebbi rendelési időt szabad hellyel**. Sürgős esetben a **Sürgős eset – a tiltás felülbírálása** jelölővel, kötelező indoklással mégis menthető; ez naplózódik, és az időpont ablakában is látszik.

## Időpont foglalása

1. Kattints egy szabad sávra a naptárban, vagy a páciens kartonján az **Időpont foglalása** gombra.
2. Válaszd ki a pácienst, az orvost és a kezelést. Tömésnél megadhatod a tervezett fogat és felszínt is – ez a kezelés indításakor automatikusan átkerül.
3. Állítsd be az emlékeztetőt (SMS, e-mail, időzítés). A páciens választását a program megjegyzi.
4. **Időtartam (v2.3):** a foglalás hossza a kiválasztott kezelés(ek) ideje (pl. gyökérkezelés: 90 perc); a ráhagyás ezen felül, a kezelés után adódik hozzá. Az ablak összesítő sora mutatja a számítást. Kézzel rövidebb idő is megadható (a program figyelmeztet, de engedi), a **Vissza a kezelés szerinti időre** gomb visszaállítja.
5. **Közeli időpont (v2.3):** ha a páciensnek bármelyik orvosnál 7 napon belül már van időpontja, a dátum mellett kiemelt jelzés látszik, a szabad időpontok között a meglévő időpont napja is kiemelve. Mentéskor felugró ablak kérdezi: **hozzáadod a meglévő időponthoz** (az időtartam megnő), **visszalépsz**, vagy **foglalsz az új időpontra**.

## Figyelmeztetések a páciens meglévő időpontjairól (v2.2)

Páciens kiválasztása után a program megmutatja, ha neki már van jövőbeli időpontja: a következő időpontot, az **ugyanazon a napon** lévőt (átfedésnél piros jelzéssel) és a **7 napon belülieket**. Ugyanazon napra újabb időpont foglalása előtt megerősítést kér. Új páciensnél a **kezelő orvos megadása kötelező**; meglévő páciensnél, ha más orvost választasz, csak tájékoztatást kapsz.

## Javasolt kezelések foglalása (v2.2)

Ha a páciensnek vannak javasolt, még be nem ütemezett kezelései, a foglalásnál jelölőnégyzettel kiválaszthatod, melyeket végeznék el ezen az időponton; ami nincs bejelölve, egyeztetendő marad a Teendők között. Minden tételnél látszik, melyik alkalmon javasolták, és ki végzi. Egy időponthoz egy orvos tartozik. Ha a javasolt határidő az időpont előtt lejár, a program figyelmeztet.

## Időpont törlése, összevonása (v2.2)

A jövőbeli időpont **Lemondás** vagy **Törlés** gombja kötelező okot kér, és megkérdezi, mi legyen a javasolt kezelésekkel (visszakerülnek a Teendők közé, vagy átkerülnek a páciens másik időpontjára). A törölt időpont a kartonon **30 napig visszaállítható**, a törlés után pedig a **Visszavonás** gombbal azonnal is. Az **Összevonás** a páciens két időpontját vonja egybe (eltérő orvosnál te döntöd el, ki marad), a **Tételek áthelyezése** egyes tételeket visz át a másik időpontra.

**Törlés és lemondás (v2.4):**

- A gombok az időpont ablakán kívül az **időpont szerkesztő ablakában** is megvannak (**Törlés (téves rögzítés)** és **Lemondás**, jövőbeli, még nem rögzített kezelésű időpontnál), valamint a páciens kartonján, a Kezelések → Következő kezelések részben az időpont sorában (**Törlés**, a **Szerkesztés** mellett).
- A megerősítő ablak felsorolja az időpont összes tételét, és háromféle sorsot kínál: **vissza „javasolt – még nincs időpont” állapotba** (Teendők → Egyeztetendő kezelések), **átkerülnek a páciens másik jövőbeli időpontjára**, vagy **törlés a tételekkel együtt**.
- Ha a páciens erről az időpontról már kapott értesítést, a program megkérdezi, küldjön-e értesítést a lemondásról vagy törlésről (a demóban tényleges küldés nélkül).

## Ha a páciensnek ekkor már van időpontja – összevonás (v2.4)

Ha ugyanannak a páciensnek az új foglalás ideje átfed egy meglévő időpontjával, **A páciensnek ekkor már van időpontja** ablak jelenik meg:

- **Összevonás egy időponttá** (alapértelmezett): az új kezelés a meglévő időpontba kerül; a kezdés marad, az időtartam a két kezelés összege, a ráhagyás a nagyobbik. Eltérő orvosnál a program megkérdezi, melyik orvos maradjon (egy időponthoz egy orvos tartozik). Ha az összevont időpont ütközne a következővel vagy túllógna a rendelési időn, a program felajánlja aznap a legközelebbi megfelelő kezdést (**Áthelyezés**); ha nincs ilyen, másik napot vagy külön időpontot kell választani.
- **Külön időpont:** az új foglalás külön, ütköző időpontként mentődik (a naptárban egymás mellett látszik, és „Időpont-ütközés” teendő keletkezik).
- **Vissza:** semmi nem mentődik.

Az összevonás és a külön foglalás is visszavonható az utána megjelenő üzenet **Visszavonás** gombjával. Ha a páciens a meglévő időpontról már kapott értesítést, a program rákérdez, küldjön-e értesítést a módosításról (a demóban szimulált).

## Ütköző időpontok (v2.4)

- Az egymással átfedő időpontok a naptárban **egymás mellett**, egyenlő szélességű sávokban látszanak, dupla felkiáltójellel és piros kerettel. Szaggatott a keret, ha csak a ráhagyás fedi át a másikat; halvány a jelzés, ha az átfedést szándékosnak jelölték.
- Ha van kezelendő ütközés, a naptár fölött sáv jelzi: **„N időpont-ütközés – kezelendő”**; rákattintva a Teendők ütközés-listája nyílik meg.
- Az időpont ablakában elöl látszik, kivel ütközik (**Ütközik** / **A ráhagyás ütközik**); **Az ütköző időpont megnyitása** gomb a másik időpontot nyitja meg, a **Szándékos átfedés** gomb jóváhagyja az átfedést (például két szék, két asszisztens).
- A Teendők között minden ütközés **Időpont-ütközés** teendőként jelenik meg, lásd a Teendők fejezetet.

## Ráhagyási idő

A bonyolultabb kezelések (például foghúzás, gyökérkezelés, implantátum) után, illetve a „ráhagyást igényel” jelölésű pácienseknél a naptár tartaléksávot hagy. Ez lila csíkozással látszik, és oda nem foglalható másik időpont. Ha egy páciens az elmúlt évben többször késett, a kartonja felajánlja a jelölés bekapcsolását.

# Páciensek és ügyfélkarton

A **Páciensek** listában névre, telefonszámra vagy TAJ-számra lehet keresni. A páciens nevére kattintva nyílik meg az ügyfélkarton.

## Az ügyfélkarton részei

- **Gyors összefoglaló:** a kartonból automatikusan összeállított kivonat (legutóbbi kezelés, teendő, következő időpont és a meg nem jelenés kockázata). **(v2.12)** Ha a kezelés diktálás nélkül készült, nincs benne üres idézőjel.
- **Egészségügyi figyelmeztetés:** például allergia, vérhígító. Mindig piros kiemeléssel látszik, és a nyomtatott (PDF) kartonra is rákerül. Ide csak egészségügyi adat kerül.
- **Belső megjegyzés:** adminisztratív információ (például „cégre kéri a számlát”). Csak kinyitva vagy fölé húzott egérrel látszik, a PDF-re nem kerül rá.
- **Fogazat:** a születési dátum alapján a program tejfogazatot vagy maradó fogazatot javasol; egy kattintással átváltható. A váltás dátummal mentődik.
- **Kontroll:** mikor esedékes a következő fogkő-eltávolítás vagy állapotfelmérés.
- **Fogtérkép:** ívelt, röntgenszerű ábra a korábbi kezelésekkel színkódolva. Egy fog fölé állva látszik a fog története. Ha van feltöltött röntgenkép, egy kattintással arra váltható.
- **Parodontális státusz (v2.12):** a diagram és az utolsó mérések, a korábbi felvétellel összevetve (ha a funkció be van kapcsolva a Beállításokban).
- **Beültetett implantátumok:** fogszám, termék és gyártási szám (LOT).
- **Aláírt nyilatkozatok:** a tableten aláírt beleegyező nyilatkozatok PDF-ben.
- **Kezelések** naponként, a leírással, a felhasznált anyagokkal és a csatolmányokkal.

## A kezelések melletti jelzések

- **EESZT:** beküldésre vár / beküldve. Rákattintva látszik, mi kerülne a jelentésbe.
- **Tájékoztató:** a páciensnek szóló összefoglaló állapota (jóváhagyásra vár, jóváhagyva, elküldve). **(v2.4)** Ha a páciens e-mailes értesítést kér, a jelzés a jóváhagyási sor állapotát mutatja: **tájékoztató: az orvos jóváhagyására vár**, **tájékoztató kiküldve (e-mail)** a dátummal, vagy **tájékoztató: nem került kiküldésre** (lejárt jóváhagyás nélkül, vagy az orvos nem tartotta szükségesnek); rákattintva a Teendők → Jóváhagyásra váró tájékoztatók nyílik meg.
- **Nem történt meg (v2.4):** ha a „Mai feladat” egyik tervezett tételét „nem történt meg” jelöléssel mentetted, a kezelés alatt piros sor mutatja (a megjegyzéssel), és a következő alkalom „következő lépéseként” jelenik meg.
- **♨ S-…:** a kezeléshez használt sterilizált műszercsomag tételszáma.
- **LOT:** a nyomon követett anyagok gyártási száma.
- **Anyagköltség:** a felhasznált anyagok értéke átlagáron.

A nap fejlécében a **Számla előkészítése** és a **PDF ügyfélkarton** gomb található.

**(v2.4)** A kartonon a **Kezelések → Következő kezelések** részben az előjegyzett időpontok és a javasolt kezelések sorában **Kezelés indítása** gomb is van: a kezelés innen indítva is a „Mai feladat” összefoglalóval nyílik. Ha egy másik kezelés még folyamatban van, a program megkérdezi, elveted-e. Az időpont sorában a **Törlés** gomb a teljes időpontot törli (lásd Időpont törlése).

# Kezelés diktálással

## A kezelés indítása

A kezelés a naptárban egy időpontra kattintva (**Kezelés indítása**), vagy a páciens kartonjáról az **Új kezelés** gombbal indul. Időpontból indítva a páciens, a kezelés típusa és a tervezett fog/felszín automatikusan átkerül. **(v2.7)** Az időpont tervezett tételei, fogai és várható anyagai is előtöltődnek, „tervezett” (kék) állapotban: mindegyiknél választhatod, hogy **Elvégezve**, **Nem történt meg** vagy **Elhalasztva**. Ha a diktálásban elhangzik ugyanaz a tétel, az megerősíti a tervezettet. A készlet csak mentéskor csökken. **(v2.4)** A páciens kartonjáról az időpont vagy a javasolt kezelés sorában lévő **Kezelés indítása** gombbal is indítható.

**(v2.12)** A **Kezelés** menüben a **Mai páciensek** tömör, középre igazított lista; az egész sor kattintható, a kezelés innen indul.

## Mai feladat (v2.4)

A kezelés képernyő legfelső sávjában, a **Diktálás** gomb mellett a **Mai feladat** rövid összefoglalója látszik: a tervezett tételek, mellettük az állapotuk (pipával **elvégezve**, **még nincs rögzítve**, **nem történt meg**), több tételnél a „kész” számláló. Ha nincs előre tervezett kezelés, ezt írja ki; a mai kezelés ilyenkor diktálással rögzíthető. A páciens kiemelt egészségügyi figyelmeztetése lenyitás nélkül is mindig látszik.

- A **Részletek** gomb lenyitja: a páciens, az időpont (dátum, idő, időtartam, orvos), az időponthoz rögzített megjegyzés és az előző alkalom „következő lépése”. Innen nyílik **Az időpont teljes összefoglalója** is.
- Ha egy tervezett tétel szándékosan elmarad, a sorában a **Nem történt meg** gombbal jelölheted, rövid megjegyzéssel (nem kötelező); a **Visszavonás** gomb törli a jelölést. Az elmaradt tétel a következő alkalom összefoglalójában „következő lépésként” jelenik meg.
- A jelölés csak tájékoztat: a mentést nem blokkolja, és a diktálás tartalmát nem módosítja. A terv nem töltődik be magától az eredménybe – ami elkészült, azt diktálni vagy rögzíteni kell.
- A sáv új kezelésnél látszik; státuszfelvételnél és lezárt kezelés szerkesztésénél egy rövid tájékoztató sor áll a helyén.

## Diktálás

Nyomd meg a **Diktálás** gombot, és mondd el, mit csinálsz. Például:

> „36-os fog, meziális és rágófelszíni kompozit tömés. Érzéstelenítés két ampulla artikainnal. Kérek öt tampont. Polírozás.”

A program felismeri:

- a **fogat** többféle formában: „36-os”, „harminchatos”, „jobb alsó hatos”, tejfogaknál „jobb alsó római négyes” is; **(v2.7)** a „fog 36”, „fog harminchat” és „36 fog” alak is fogszám, a „fog” szó nélküli szám pedig csak művelet vagy felszín mellett; **(v2.8)** a tördelten hallott fogszámot („Fogar minns hat”) és a kvadráns-kifejezést („jobb fent hatos” = 16, tejfogra is) is; **(v2.10)** fogtartományt is („híd tizennégytől tizenhatig”);
- a **felszíneket**: meziális, disztális, okkluzális (rágófelszín), vesztibuláris, lingvális/palatinális, valamint a rövidítéseket (MOD, MO, DO);
- a **kezelés típusát** (tömés, gyökérkezelés, foghúzás, implantátum…); **(v2.10)** ezen kívül az intraorális és panorámaröntgent, a varratszedést, a sebvarrást, a konzultációt, a lenyomatvételt, az ideiglenes tömést, a vezetéses érzéstelenítést és a korona rögzítését; az anyagváltozatokat (üvegionomer, fluoridlakk); a kezelés közben mondott állapotot vagy leletet („szuvas”, „törött”); a következő teendőt („két hét múlva kontroll”), amelyből Teendő és időpont-javaslat lesz;
- az **anyagokat és mennyiségeket** („két ampulla”, „kérek öt tampont”).

### Pontosabb diktálás (v2.3)

- **Felismerő:** a diktálás alapból a **pontos felismerést** (Whisper, szerveroldali) használja szakszó-listával; beszéd közben a böngésző **élő előnézetet** ad, és ha a pontos felismerés nem érhető el, az **alap felismerés** a tartalék (erről jelzés látszik). Egy felvétel legfeljebb 30 másodperces.
- **Felvétel- és hangerőjelző:** a diktálás alatt látszik a felvétel, a hátralévő idő és a hangerő; halk, túl hangos vagy hiányzó hang esetén tanács jelenik meg.
- **Zajszűrés:** a Beállítások → Diktálás lapon kapcsolható (mélyzaj-szűrés, hangerő-kiegyenlítés).
- **Szótár és hasonlóság:** a köznyelvi kifejezéseket („harminc hatos”, „polír pasta”) a program a hivatalos elnevezésre alakítja; ha egy szó csak hasonlít egy kezelés vagy anyag nevére, a diktálás után rákérdez.
- **Ellenőrzés:** a program összeveti a diktálást az előjegyzett kezeléssel és a fogtérképpel (pl. tömés hiányzó fogon), a kétértelmű mennyiségeknél („három hatos injekció”: 3 db a 6-osból, vagy 3,6) rákérdez. **(v2.25)** A kérdések egy helyen, a diktált szöveg alatt jelennek meg (lásd *Kérdések a diktálás után*).
- **Nem ezt mondtam:** az előnézetben jelezheted, ha a program rosszul hallott vagy rosszul értelmezett; a jelzés a **javítási naplóba** kerül (csak szöveg, betegadat nélkül), és segíti a szabályok tanulását.
- **AI-értelmezés (kísérleti):** a diktálás sávjában kapcsolóval bekapcsolható; lényeges eltérésnél a program megkérdezi, melyik értelmezés jó.
- **Diktálás betanítása:** a Beállítások → Diktálás betanítása lapon felolvasható szakaszokból (kb. 2 perc) a program megméri a pontosságot ezen az eszközön, és személyes javításokat javasol, amelyeket egyenként jóváhagyhatsz. Az eredmény csak ezen az eszközön érvényes.

### Egyszerű nézet és automatikus felismerő-váltás (v2.4)

A fogorvosoknak szóló (main ági) változatban a diktálás rögzített beállítással fut: a felismerőt, a zajszűrést és a többi technikai beállítást nem kell (és nem lehet) állítani, ezek csak új kiadással változnak. A v2.3-ban leírt felismerő-választó, élő előnézet, zajszűrés- és érzékenység-kapcsoló ezért ebben a nézetben nem látszik.

- **Egyszerű állapotüzenetek:** felvétel közben „Hallgatlak…”, egyszerű hangerőjelző és a hátralévő idő; tanács csak halk („Halk a hang – beszéljen közelebb a mikrofonhoz”), túl hangos vagy hiányzó hang esetén. Leállítás után „Diktálás sikeres – feldolgozom az eredményt…”; ha nem volt értelmezhető beszéd: „Nem sikerült megérteni – kérjük, mondja újra.”
- **Automatikus váltás:** a pontos felismerés mellett a böngésző felismerője a háttérben fut. Ha a pontos felismerés értelmetlen vagy használhatatlan szöveget ad, a program magától a böngésző szövegét használja, és ezt halvány sor jelzi („Alap felismerés – a pontos felismerés most nem adott használható szöveget.”). Teendőd nincs.
- **Hálózat nélkül** a Diktálás gomb inaktív, és üzenet jelzi: „Nincs hálózati kapcsolat – a diktálás most nem érhető el. A kezelést kézzel is rögzítheti.” Ha diktálás közben szakad meg a kapcsolat, a program kb. 15 másodpercen belül legfeljebb háromszor újrapróbálja; ha ez sem sikerül: „A kapcsolat megszakadt – a diktálás nem készült el, mondja újra.”
- **AI-értelmezés:** alapból bekapcsolva; a diktálás sávjában a kapcsolóval kikapcsolható, a mellette lévő **i** (tájékoztató) gomb rövid magyarázatot ad. Ha a napi AI-keret elfogy, a kapcsoló kikapcsol, a diktálás AI nélkül működik tovább.

## Ellenőrzés

**Kérdések a diktálás után (v2.25):** a diktált szöveg alatt egyetlen blokk mutatja, hány tétel rögzült, és legfeljebb három egysoros kérdést tesz fel – csak akkor, ha a válasz megváltoztatja a fogat, a kezelést, a díjat vagy a készletet. A valószínű válasz előre ki van jelölve, a **Rendben** gomb egyszerre elfogadja; bizonytalan fogszámnál nincs kijelölt válasz. Amit a program nem értett, és ami még hiányzik (például fogszín), az alatta egy összecsukott sorban nézhető meg. A megválaszolatlan kérdés nem akadályozza a mentést: a tétel **Tisztázandó** marad, díj és készletlevonás nélkül, az elhangzott szöveggel együtt a kartonon és a **Teendők** között. A **Pótlás** gombbal az asszisztens is kitöltheti; a díjba és a készletbe az **Orvos jóváhagyta** gomb után, egyszer kerül.

**Az ellenőrzés helye (v2.4):** az ellenőrizendő kérdések a **Diktálás és jegyzet** részben, közvetlenül a diktált szöveg alatt jelennek meg – csak akkor, ha van ilyen; a rész fejlécében pötty mutatja a számukat. A **Nem ezt mondtam** gomb a rész fejlécének jobb oldalán van. Alatta a fogtérkép és a **Kezelési tételek**, közvetlenül utána a **Felhasznált anyagok** következik.

**Csak a kockázatos eltérés kérdez (v2.4):** az AI és a szabályok eltérése csak kockázatos esetben kap ⚠ jelzést. Kisebb eltérésnél az anyag mennyisége mellett halvány **AI: …** gomb jelenik meg; rákoppintva átveszed az AI értékét. A kézzel javított érték miatt a program nem kérdez újra.

- **Fogtérkép:** a felismert fog kijelölődik. Kattintással kijelölhetsz vagy levehetsz fogat, a kijelölt fognál a felszínek is kattinthatók.
- **Kezelés közben bővítve:** ha a foglaláskor tervezettnél több felszínt kezelsz, a program jelzi; a díj és az anyag a kezelt felszínek szerint számolódik.
- **Felhasznált anyagok:** a program a kezelési csomagból és a diktálásból javasol. Sárga = ellenőrizendő eltérés, halvány = csak a csomagból javasolt. A mennyiség átírható, a tétel kivehető, új anyag hozzáadható.
- A gyártási számmal nyilvántartott anyagoknál a sor alatt látszik, **melyik tételből (LOT)** fog levonódni – mindig a legkorábban lejáró, még érvényes tételből. **(v2.24)** Lejárt tételből a program magától nem von le: ha csak lejárt van, a Lezárás előtt megkérdezi, azt használtátok-e.

**Több fogszám-hallás (v2.8):** ha a két felismerő más fogszámot hall, a program rákérdez: „Melyik fog: 26 vagy 25?”. Válaszig nincs kijelölt fog; **(v2.25)** válasz nélkül a tétel Tisztázandóként mentődik. A kérdésre hangon is válaszolhatsz („huszonöt”). **(v2.9)** Ha a pontos felismerő (szerver) nem válaszol, a program magától a böngésző felismerését használja, újradiktálást nem kér. A fogválasztó listák emelkedő számsorrendben vannak.

**Rövidítés és tétel ütközése (v2.7):** ha egy rövidítés neve egy katalógustétellel is egyezik, egyetlen kérdés az előnézetben megkérdezi, melyiket érted; a választást a program megjegyzi. Rövidítés mentésekor figyelmeztet, ha a név hasonlít egy másikra.

**Életszerűségi ellenőrzés (v2.10–v2.11):** a program jelzi az érvénytelen fogszámot, a korhoz vagy a fogfelszínhez nem illő tételt, a hiányzó fogon végzett kezelést és a szokatlan anyagmennyiséget (a jelzett mennyiség csak elfogadás után vonódik le). Kétértelmű mondatnál egy koppintással megkérdezi, mire gondoltál. A félrehallott szakszavakat hangzás szerint kijavítja. A korábbi kezelést ugyanazon a fogon és a gyógyszer–egészségügyi figyelmeztetés ütközését (piros jelzéssel, szemléltető lista) a program a kartonnal összevetve mutatja; az előbbi kikapcsolható. Ha egy kezelésen belül többször diktálsz, a szöveg egyetlen összefoglalóvá fűződik, és a későbbi pontosítás („nem, a 37-es”) érvényes.

## Műszercsomag és nyilatkozat

- **Sterilizált műszercsomag:** válaszd ki, melyik sterilizálási tétel csomagjával dolgozol. A program alapból a legfrissebb, megfelelt ciklust ajánlja. Ha aznap még nem volt Bowie–Dick-teszt, figyelmeztet.
- **Beleegyező nyilatkozat:** a **Nyilatkozat aláíratása tableten** gombbal (lásd külön fejezet).

## Azonnali előnézet és mentés (v2.2)

A diktálás leállításakor a program azonnal feldolgozza a szöveget, és előnézetet ad a fogakról, tételekről és anyagokról. A kimondott anyag megerősítés nélkül kerül a felhasznált anyagok közé. **(v2.25)** A bizonytalan nevű vagy szokatlan mennyiségű anyagra a kérdésblokk kérdez rá; válasz nélkül az anyag nem vonódik le, Tisztázandó marad. A **Mentés** gombbal (majd a Lezárással) kerül a kartonba, és csak ekkor vonódik le a készlet. Ha kilépsz mentés nélkül (**Mégse**), a program három választást ad **(v2.28)**: **Törlés**, **Kilépés, piszkozat marad** vagy **Vissza**. **Törlés** – a nem mentett kezelés (diktálás, tételek, anyagok, kérdések, piszkozat, a munkamenetben feltöltött csatolmány és nyilatkozat) elvész, a Mai pácienseknél újra **Indítás** látszik; a program még egyszer rákérdez, mert ez nem vonható vissza. **Kilépés, piszkozat marad** – a diktált szöveg **7 napig piszkozatként megmarad**, a **Folytatás** gombbal visszaállítható, a készlet nem változik. A **Vissza** gombbal a kezelésben maradsz. Telefonon a gombok egymás alatt vannak. Lezárt kezelés szerkesztésénél a **Törlés** csak a módosításokat veti el (a szerkesztés közben feltöltött csatolmánnyal együtt), a mentett kezelés változatlan marad.

## Egy diktálás – minden benne (v2.14–v2.18)

- Nem kell előre gombbal választani, hogy kezelés, státuszfelvétel vagy paró státusz következik **(v2.14)**. A képernyő a tervezett kezelés szerint nyílik (Státuszfelvétel-időpontnál a fogtérkép státusz-nézete, Paro-státusznál a parodontális diagram), és a diktálás bármikor átvált. Kis jelvény mutatja, mit rögzít éppen. A **Státuszfelvétel** és a **Paro-státusz** gomb csak a kézi rögzítéshez kell.
- Új időpont-típusok: **Státuszfelvétel** és **Paro-státusz**. A Lezárásban az **Ez a vizit: …** sor mutatja a vizit fajtáját, és ott javítható.
- **Állapotfelmérés tétel (v2.16):** csak akkor keletkezik, ha az időpontnál ezt választották, vagy kimondják: „Státuszfelvétel”. Ha kezelés közben pár fog állapotát mondod, csak a fogállapot rögzül, díj nélkül.
- **Váltószavak (v2.16–v2.17):** a „Most a kezelés”, „Státusz vége” csak nézetet vált. Nem kerül a megjegyzésbe, a páciensnek küldött szövegbe és a kartonra mentett leírásba.
- **Fogállapotok (v2.15, v2.17, v2.18):** a „18-as fog hiányzik, 46-os fog korona” fogállapot, nem kezelés. Az összefoglalóban egy sor jelenik meg („Lelet / státusz: 16 ép, 17 tömött, 18 hiányzik …”), csak a mostani vizit állapotaival.
- **Fogszín (v2.17, v2.19, v2.20):** a kimondott fogszín („A2-es fogszín”) a töméshez kerül, látszik a tételen, az összefoglalóban, a kartonon, a PDF-ben és a páciensnek küldött szövegben. A tömőanyag színe a kimondott fogszínt követi.

## Életszerű diktálás (v2.19–v2.28)

- **Tagadás:** a „nem húztuk ki”, „nem kellett érzésteleníteni”, „… nélkül” után nem lesz tétel és nincs anyaglevonás; az előnézetben áthúzva látszik. Tervezett tételnél a „nem végeztük el” díj nélkül jelöli, a terv megmarad.
- **„Eltávolít / levesz / kivesz”:** a tárgy dönt: fogkő → fogkő-eltávolítás, fog → foghúzás, korona → korona eltávolítása, varrat → varratszedés; a régi tömés eltávolítása nem új tétel.
- **Több fog egyszerre:** a „36, 37 okkluzális tömés” fogonként külön tételt ad. A rövid, távirati alak („36, MO, kompozit, A3-as”) is tömés; ha csak fogszám és felszín hangzik el, a program megerősítést kér.
- **Gyökérkezelés:** a trepanálás, a csatornatágítás, a kalcium-hidroxid betét és a végleges gyökértömés külön díjtétel; a „kontroll röntgen” csak röntgen.
- **Jövő idő:** a „majd ki kell húzni” javasolt kezelés, a „kontroll két hét múlva” következő teendő.
- **Kimondás és javítás:** érthető a „lent balra a hatos”, a „fenn”, „lenn”, a tejfog betűjele vagy római száma, a „mind a négy bölcsességfog”. Az önjavítás („harminchetes… nem, bocs, harminchatos”) a javított fogra érvényes.
- **Szinonimák (v2.20, v2.27):** a rövidítés, a teljes alak és a köznyelvi változat ugyanazt jelenti (OD = okkluzodisztális, szuri = injekció, szutúra = varrat, OP = panorámaröntgen, CT = CBCT). Az egybetűs felszín (B, P, L) csak a fogszám és a „tömés” között értendő.
- **Híd (v2.22):** a „24-es, 26-os híd” háromtagú: a 25-ös a pótolt fog, a díj tagonként számolódik, előkészítés csak a pilléreken.
- **Ideiglenes korona, sebvarrás (v2.22):** ha elhangzik, külön díjtétel (hídnál tagonként).
- **Bölcsességfog (v2.28):** fogszám nélkül a program megkérdezi, melyik nyolcas (18, 28, 38 vagy 48), fokozat nélkül a fokozatot is. Az „és”, „illetve”, „meg”, „valamint” és a fordított szórend is működik.

## Kérdések, „Nem értettem” és pótlás (v2.25–v2.27)

- Ami elhangzik, abból tétel vagy kérdés lesz, vagy a **Nem értettem** sorba kerül.
- A diktálás végén felül látszik, hány tétel rögzült, alatta legfeljebb három kérdés kész válaszgombokkal. A **Rendben** gomb az előre kijelölt válaszokat egyszerre elfogadja.
- **(v2.26)** Ha a program hangzás alapján sejti a hiányzó fogat, kezelést vagy anyagot, kérdésként ajánlja fel. Bekapcsolt AI-értelmezésnél az AI is adhat javaslatot a nem értett részre. Mindkettő csak koppintásra kerül be.
- A megválaszolatlan tétel **Tisztázandó** marad: díj és készletlevonás nélkül látszik a kartonon és a Teendők között, az eredeti szöveggel. Később pótolható, és az orvos jóváhagyja (**Orvos jóváhagyta**); ekkor vonódik le az anyag.

## Kimondott anyag és új anyag (v2.20–v2.25)

- **(v2.20–v2.21)** A felismert, ismert anyag megerősítés nélkül, a kimondott mennyiséggel kerül a **Felhasznált anyagok** közé. A kezelési csomag szerint várt, de el nem hangzott anyag csak felajánlás (**Hozzáadom**).
- **Új anyag (v2.20):** ha a program ismeretlen anyagot hall, **Új anyag** jelzést ad a hallott névvel; a név javítható, vagy meglévő anyag választható. Jóváhagyás után bekerül az anyagtörzsbe **adatai hiányosak** jelöléssel. Az asszisztens a Teendők közül pótolja az egységet, az árat és a készletet; levonás csak ezután van.
- **(v2.25)** A „Gradia” kompozitot jelent; a Brilliant Flow külön anyag, nem a Gradia Flow készletéből fogy.
- **(v2.17)** A fog tételkártyáján a 📦 sor a ténylegesen levonásra kerülő mennyiséget mutatja.
- **(v2.24)** Ha a tervezett kezelés valamelyik anyagából csak lejárt tétel van, a program már a kezelés indításakor szól. Lezárás előtt az **Igen, ezt** választással a lejárt tétel a kartonban jelölve kerül be, a **Nem, új tétel** a bevételezéshez visz.

## Kezelési tételek és díjlista (v2.13–v2.19)

- **Bővített díjlista (v2.19):** 117 kezelés 13 csoportban, mintaárakkal. Az ár függhet a fog típusától (front, kisőrlő, nagyőrlő), a felszínek számától vagy a választott változattól. Tejfognál „Tejfog eltávolítása”.
- **Kezelésválasztó:** kereső (ékezet nélkül, szinonimákra is), **Mondd** gomb, **Gyakori** sor, csoportok darabszámmal; több tétel kijelölhető (**Hozzáadás (N)**). Billentyűzettel: gépelés, nyilak, Enter, Esc.
- **Csoportok kikapcsolása:** a Beállításokban megadható, mely csoportok látszanak; a kikapcsolt csoport tételei diktálásból sem keletkeznek.
- **(v2.13)** A kézi művelet-mező a köznyelvi alakot is elfogadja („kompozit tömés”, „gyöki”).
- **(v2.15)** A fog nélkül tervezett tömést a diktált fog tölti ki, nem lesz dupla tétel.
- **(v2.13–v2.14)** A törlés utáni **Visszavonás** a tételt az anyagaival együtt visszaállítja.

## Szakmai összefoglaló a kartonba (v2.13–v2.18)

- Az AI a diktálásból és a rögzített tételekből, anyagokból szakmai összefoglalót ír, ✦ jelöléssel. A mentés egyben jóváhagyás: a Lezárásban látott szöveg kerül a kartonba.
- Az orvos az **Átír** gombbal javíthatja; az átírt mondat orvosi szöveg, a **Jóváhagyás** sor megőrzi az eredetit. Lezárt kezelés szerkesztésekor is betöltődik és átírható.
- Tétel vagy anyag módosítása után az összefoglaló néhány másodperc múlva magától újraíródik („Összefoglaló frissítése… kérem, várjon”); a Lezárás megvárja. Ha az AI nem érhető el, a sablonos tényrész mentődik, az AI-bekezdés üres marad.
- A program az összefoglalót összeveti a tételekkel; eltérésnél **⚠ Eltérés** jelzést ad. Nem diktált panaszt, leletet vagy diagnózist nem írhat bele – ha mégis, a program kiveszi vagy jelzi.

## Jelentés fül (v2.26)

- A kezelés gombsorában a **Jelentés** fül elvégzett tételenként mutatja a fogat, a felszínt, a diagnózist (BNO-kód és név) és a kezelést (NEAK-finanszírozásnál a NEAK fogászati kóddal), ✓ vagy ⚠ jelzéssel.
- A lista a Lezárás megnyitásakor frissül, és onnan egy kattintással megnyitható.
- Hiányzó vagy többféle lehetséges diagnózisnál ⚠ látszik, és az orvos rövid listából választ; a program diagnózist nem talál ki. Hiányzó diagnózissal is jóváhagyható, a pótlás a Teendők közé kerül.
- A finanszírozás (**magán** vagy **NEAK**) alapértékét a Beállításokban adhatod meg, a kezelésnél átváltható; a demóban alapból magán.
- Jóváhagyás után a jelentés rögzül, és a kartonon visszanézhető. **Demó – nem kerül beküldésre.**

## Kezelési tételek és anyagok a képernyőn (v2.12)

- **Fog-panel:** a fogtérkép alatt a kijelölt fog panelje: a felszín-négyzet, a fog mai tételei, a **+** gomb, az anyagok és az előzmények.
- **Két oszlop:** a **Kezelési tételek** és a **Felhasznált anyagok** széles képernyőn egymás mellett látszik.
- **Új tétel és törlés:** új tétel a **+ Tétel** gombbal vehető fel, törlés a 🗑 ikonnal (a tervezett tételnél is); a törlés a **Visszavonás** gombbal visszafordítható. A felhasznált anyagok automatikusan követik a felvett vagy törölt tételt. A tételek fölötti gombsor megszűnt (v2.8).
- **Egységes gombok:** minden hozzáadás „+ Hozzáad” gomb (vagy az elem nevével: „+ Tétel”, „+ Anyag”, „+ Javaslat”). Az ikonsor gombjai felirattal állnak: „Sterilizált műszercsomag”, „Nyilatkozat”, „Csatolmány”.

## Kezelési összefoglaló (v2.10–v2.11)

Az összefoglaló a **Diktálás és jegyzet** alatt látszik. A tényrész (fog, felszín, kezelés, anyag, lelet) sablonból készül a jóváhagyott tételekből; a szabad közlésekből (gyógyszer vagy tanács, lefolyás, fogszín, szövődmény, tájékoztatás) a program jelölt (**✦**) mondatot fogalmaz. A szakaszok: Panasz, Lelet / státusz, Diagnózis, Elvégzett kezelés, Tanács a páciensnek, Terv / következő teendő, Megjegyzés, Tájékoztatás.

- A jelölt mondatnál két lehetőség van: a mondat szövegére kattintva **helyben átírható**, a **✕ Töröl** pedig megerősítés nélkül törli (visszavonható). Külön „Elfogad” gomb nincs: mentéskor a nem törölt jelölt mondatok elfogadottnak számítanak.
- A **Hiányzó adat** sor **(v2.25: a kérdésblokk alján, összecsukva)** jelzi, mi maradt ki (például fogszín, munkahossz); diktálással pótolható, a **nem releváns** jelöléssel elvethető. Nem akadályozza a mentést.
- A páciensnek szóló, szakszó nélküli változat csak a kiküldéskor, az előnézetben látszik (lásd Páciens-tájékoztató).

## Parodontális státusz diktálással (v2.12)

A **Paro-státusz** gombbal, vagy ha kimondod, hogy „parodontális státusz következik”, a program külön módba vált: fogonként hat ponton rögzíti a tasakmélységet, a vérzést és a mozgathatóságot, és diagramot rajzol a fogtérkép mintájára. A felvétel szóban („parodontális státusz vége”, „paro kész”, „vissza a kezeléshez”) vagy egy kezelési mondattal ér véget. A kezelési diktálásba szólt mérés is kattintás nélkül a diagramra kerül, és az általános fogazati státusz is így rögzül; mindkettő a záró összesítőben hagyható jóvá. A kártya a korábbi felvétellel összevetve mutatja a változást. A funkció a **Beállítások → Parodontális státusz** kapcsolóval kikapcsolható.

## Mentés és záró összesítő (v2.12)

A **Mentés** (az ellenőrzések után) záró összesítőt nyit: soronként bepipálható lépések – karton, készletlevonás, következő időpont, recall (kontroll-meghívó), páciens-tájékoztató, valamint a diktálásból felismert státuszok jóváhagyása –, és egyetlen **Lezárás** gomb futtatja őket. Számla nincs benne. Ha maradt megerősítetlen tervezett tétel, a program egyszer, összesítve kérdez: **Mind elvégezve**, **Egyenként** vagy **Nem történtek meg**.

## Jóváhagyás

A **Mentés**, majd a **Lezárás** után:

1. a kezelés a kartonba kerül;
2. az anyagok levonódnak a raktárból (a nyomon követett anyagoknál a gyártási számmal együtt);
3. a program figyelmeztet, ha valamelyik anyag 10% alá csökkent vagy mínuszba ment;
4. felajánlja az érintett fogak státuszának frissítését (tömés után tömött, húzás után hiányzik…);
5. elkészül a **páciens-tájékoztató vázlata**, amelyet az orvosnak jóvá kell hagynia.

Egy korábbi kezelés a kartonon a **Szerkesztés** gombbal módosítható; a különbözet a raktárban korrekcióként jelenik meg.

## Rövidítések (v2.4)

A rövidítés egy szóval előhívott tételcsoport (műveletek és anyagok mennyiséggel), például „szokásos kontroll”. A nevét kimondva a diktálásban a tételek normál sorként jelennek meg („rövidítésből: …” jelöléssel), és szerkeszthetők. A rövidítés személyes, és nem tartalmaz betegadatot.

- **Módosítás ugyanabban a mondatban:** fogszám („… a 36-osra”), kiegészítés („…, plusz két tampon”), mennyiség felülírása („…, érzéstelenítés két ampulla”), elhagyás („…, de polírozás nélkül”). Az elhagyott sor áthúzva megmarad, és a **Visszaállítás** gombbal visszahozható. Ha a fogszámhoz kötött műveletnél nem hangzik el fog, ⚠ sor kérdezi: **Melyik fog?**; ha a „nélkül” több tételre is illik, a program megkérdezi, melyik maradjon ki.
- **Létrehozás:** a **Diktálás és jegyzet** részben a **Mentés rövidítésként** gombbal a mostani eredményből, vagy a **Beállítások → Diktálás → Rövidítéseim → + Új rövidítés** gombbal kézzel. Az ablakban megadod a nevet (gépelve, vagy a **Név diktálása** gombbal), a további elhangzó alakokat (vesszővel), és kijelölöd a tételeket; a katalógusból és a raktárlistából újak vehetők fel. **Rövidítés mentése** után a következő diktálástól él.
- **Ajánlás:** ha egy kombinációt 30 napon belül háromszor mentesz, a mentés után a program felajánlja: „Gyakran diktálod ezt a csoportot – rövidítést készítsek belőle?” (**Rövidítést készítek**). Ha egy rövidítés anyagmennyiségét többször ugyanúgy módosítod, felajánlja az alapérték frissítését (**Frissítem**).
- **Rövidítéseim:** a Beállítások → Diktálás lapon a lista mutatja a nevet, az elhangzó alakokat, a tételeket és a használatot; a rövidítés ki-be kapcsolható, szerkeszthető, törölhető. A **hibás** jelölés azt mutatja, hogy egyik tétele már nem létezik.

## Tanult javítások és értelmezések (v2.4, v2.5)

- **(v2.4)** A program a kijavított szóból önállóan tanul: a kiejtési javítás csak rád vonatkozik, a szakmai a rendelő minden felhasználójára. A tanult javítások központilag is mentődnek, így eszközcsere után is visszatölthetők; a main ágon tanultak a teszt ágon is érvényesek, fordítva nem.

- Ha kijavítasz egy félreértett szót („Nem ezt mondtam”, vagy a ⚠ sor választása), a program a következő diktálástól magától javítja.
- Ha a szöveg jó volt, de a program rosszul értelmezte (pl. kézzel átírod a mennyiséget, a kérdésnél másik fogat vagy anyagot választasz), a javításból **értelmezési szabály** lesz, pl. „kérek öt tampont” → Vattatampon 5 db. Ez a rendelő minden felhasználójára érvényes.
- A fogszámot, műveletet vagy anyagot módosító tanult szabály első alkalmazásakor a sor **„Korábbi javításod alapján”** jelölést kap, és a **Visszavonás** gombbal egy koppintással visszavonható.
- A tanult javítások listája: **Beállítások → Diktálás → Tanult javítások / Tanult értelmezések** (megtekinthető, kikapcsolható, törölhető). A demóban a tanult javítások ezen az eszközön érvényesek; a diktálás mentésekor központilag is mentődnek.

## Öntanulás és a Beállítások → Diktálás (v2.10–v2.11)

Az első javítás után a program **„Tanult javaslat”** jelzést ad, a második egyező javítás után automatikus szabályt hoz létre. A tanult szabályok listája a **Beállítások → Diktálás** lapon van, egyenként törölhető.

## Fogazati státusz felvétele diktálással

A kezelés képernyőn a **Státuszfelvétel** gombbal válthatsz. Mondd fogról fogra: „18-as és 28-as hiányzik, 16-os korona, 36-os tömött, 13-tól 23-ig ép, a többi ép.” Ilyenkor a program nem jelöl ki kezelést, és nem von le anyagot. A felismert státusz vázlat: a fogra kattintva javítható, és csak a jóváhagyás után mentődik. Ha a diktált állapot ellentmond a korábbi kezeléseknek, a program jelzi.

# Diktálás betanítása – lépésről lépésre

Ez a fejezet a main ági (fogorvosoknak szóló) egyszerű nézetet írja le. A teszt ági részleteket a fejezet végén a „Fejlesztői nézet (csak a teszt ágon)” szakasz tartalmazza.

## Mire való?

A betanítás nem a hangodat tanítja a gépnek. Azt méri, mely szavakat érti félre a felismerő nálad, ezen az eszközön és ezzel a mikrofonnal, és ezekből javítási szabályt javasol. A jóváhagyott szabályok minden további diktálásnál maguktól lefutnak.

A demóban a tanult javítások ezen az eszközön (ebben a böngészőben) érvényesek. Kb. 2 perc; ajánlott, nem kötelező. Az éles bevezetés előtt minden diktáló felhasználónak el kell végeznie.

## Előkészület

- Csendes hely, és az az eszköz és mikrofon, amellyel a rendelőben ténylegesen diktálsz.
- Természetes tempóban beszélj, úgy, ahogy kezelés közben diktálsz.

## Lépések

1. Nyisd meg: **Beállítások → Diktálás betanítása**. A képernyő tetején a **Hogyan használd?** sor lenyitva röviden összefoglalja a lépéseket.
2. Az első szakasznál nyomd meg a **Felolvasom** gombot, és olvasd fel a szöveget egyben. Felvétel közben a sávon látod a hátralévő időt (szakaszonként legfeljebb 30 másodperc); a gomb ilyenkor **Leállítás**. Ha elszóltad magad, mondd el újra.
3. Visszajelzés a szakasz után: **Jól felismertem** (zöld): nyomd meg a **Tovább** gombot. **Néhány szót másképp hallottam** (sárga): látod a szavakat (pl. felolvasott: fog – hallott: fok). Itt még nem döntesz a szabályról: a **Tovább így is** csak továbblép, a program megjegyzi az eltérést. Ha elszóltad magad, vagy nagyon más lett: **Mondja el újra**. **Nem sikerült megérteni** (piros): a program kiírja az okot (pl. halk hang); javíts rajta, és nyomd meg a **Mondja el újra** gombot.
4. A visszajelzés alatt látod, mit tanult a program: „1 új javítási javaslat készült” vagy „Nincs új javítás”.
5. Folytasd a többi szakasszal. Nem kell mindnek zöldnek lennie: a sárga szakaszokból lesz a javaslat.
6. A végén, az Összefoglalóban döntsd el a javaslatokat egyenként (pl. „ha ezt hallja: fok → értse úgy: fog”). Tömeges jóváhagyás nincs.
7. Mentés: automatikus, külön „Eredmény mentése” gomb nincs. Az előzmények a képernyő alján látszanak.

## Mikor hagyd jóvá a javaslatot?

A kulcskérdés nem az, hogy hasonlít-e a két szó, hanem ez: **előfordulhat, hogy a diktálásban a hallott szót valóban azt akarod mondani?** Ezt a kérdést a program minden javaslat mellett kiírja.

- **Nem fordulhat elő:** „Jóváhagyom” (pl. „fok” → „fog”, ha nem diktálsz hőmérsékletről vagy szögről; „harmincsat” → „harminchat”).
- **Igen, előfordulhat:** „Nem” (pl. ha a „hat”-ot „negyvenhét”-nek értené, a szabály minden helyes „hat”-ot elrontana). Számoknál és fogszámoknál légy a legóvatosabb.
- **Bizonytalan vagy:** „Nem”. Ha az eltérés rendszeres, a program később újra felveti.
- Nagyon eltérő szavaknál a program nem javasol szabályt, hanem ismétlést kér.
- A jóváhagyott szabály azonnal él. Megtekinthető, kikapcsolható, törölhető: **Beállítások → Diktálás → Tanult javítások**, illetve **Beállítások → Kódtáblák és szinonimák → Személyes javítások**.

## Mit jelent az eredmény?

- Az Összefoglalóban szavas minősítés látszik: **jó**, **közepes** vagy **gyenge**. Ez azt mutatja, a felolvasott kifejezések mekkora részét ismerte fel helyesen a felismerő – nem a te pontszámod.
- A gyenge eredmény nem hiba: éppen ez a betanítás nyersanyaga.
- Értelmetlen szöveg vagy „Nem érkezett értelmezhető beszéd” üzenet esetén a hang vagy a kapcsolat volt a gond (halk mikrofon, nincs hálózat): mondd el újra. Ez a szakasz nem számít bele az eredménybe.
- Ha a „Most a tartalék felismerő dolgozott” üzenet jelenik meg, nincs teendőd.

## Mikor érdemes megismételni?

- Új eszköz vagy új mikrofon esetén.
- Ha a diktálás újra gyakran téveszt. Ismételt betanításnál az Összefoglaló megmutatja, javult-e az előzőhöz képest; az **Újrakezdés** gombbal bármikor újraindítható.

## Fejlesztői nézet (csak a teszt ágon)

- A szakaszok mellett százalék látszik, felismerőnként feliratozva (pl. „Whisper: 80% – böngésző: 70%”): mindegyik a saját felirata szerinti felismerőre vonatkozik; a jobbat a program magától kezeli.
- A szavas minősítés határai: jó 90% felett, közepes 75–89%, gyenge 75% alatt.
- Az Összefoglalóban a felismerőnkénti és a kategóriánkénti százalék, az Előzményekben a felismerő és a zajszűrés is látszik; a „Fejlesztői részletek” panel a nyers szövegeket mutatja.
- **(v2.4)** A teszt ágon ezen felül a Beállítások → Diktálás lapon próbabeállítások, a Beállításokban külön **Diktálás-labor** fül, a kezelés képernyőn **Fejlesztői részletek** panel, a Névjegyben a **Látogatások** nézet érhető el. Ezek a main ágon nem jelennek meg, a fogorvosnak nincs velük teendője.

# AI a Molióban

**(v2.13)** A Molio néhány helyen mesterséges intelligenciát (AI-t) használ, hogy kevesebb időt kelljen az adminisztrációval tölteni. Ez a fejezet leírja, mire jó, mire nem, és mire kell figyelni.

## Hol használ AI-t a program?

- **Diktálás:** a kimondott szöveget gépi beszédfelismerő alakítja írássá. A szöveg mentés előtt látható és javítható.
- **Diktálás értelmezése (AI-értelmezés):** a szabályalapú értelmező mellett egy AI is kiolvassa a diktálásból a fogat, a kezelést, az anyagot és a mennyiséget. Ha a kettő eltér, vagy az AI javasol valamit egy nem értett részre, az csak az Ön koppintására kerül be.
- **Szakmai összefoglaló:** a kartonba kerülő összefoglalót AI írja a diktálásból és a rögzített tételekből. Csak azt foglalja össze, ami elhangzott vagy rögzítve van.
- **Páciensnek szóló összefoglaló:** az AI közérthetően átfogalmazza, mi történt és mire figyeljen a páciens – csak az orvos által rögzített tanácsokból.

Az AI által írt mondatokat kis ✦ jel mutatja (rámutatva: „AI-javaslat”). A páciensnek küldött szöveg alján ez áll: „AI segítségével készült, orvos által jóváhagyva.”

## Mire NEM való?

- **A Molio nem diagnosztizál és nem javasol kezelést.** Nem állapít meg betegséget, nem értékel röntgent vagy fotót, nem dönt helyett. A program rögzíti, rendszerezi és összefoglalja azt, amit az orvos megállapított és elvégzett.
- Az egészségügyi figyelmeztetés (allergia, érzékenység) az Önök által rögzített adat, nem a program következtetése.
- A program a hangból nem azonosít senkit, és nem következtet érzelmekre, stresszre vagy hangulatra.

## Mire figyeljen?

- **A felismerés tévedhet.** Félrehallott fogszám, anyagnév vagy mennyiség előfordulhat. Mentés előtt nézze át a tételeket és a kérdéseket.
- **Az összefoglalót mindig olvassa át.** A Mentés egyben jóváhagyás: amit jóváhagy, az kerül a kartonba. Ha egy AI-mondat nem pontos, írja át („Átír”); az átírt mondat orvosi szövegnek számít, az eredetit a „Jóváhagyás” sor megőrzi.
- Ha a program eltérést jelez („⚠ Eltérés…”), nézze meg azt a mondatot.
- Ha az AI nem érhető el, a program AI nélkül is működik: a tételek és a sablonos összefoglaló elkészülnek.

## Adatvédelem

- Az AI-nak küldött szövegből a program kiszűri a páciens nevét, TAJ-számát, születési dátumát, címét, telefonszámát és e-mail-címét. A hangfelvételből ez nem szűrhető ki, ezért diktálás közben ne mondjon nevet vagy más azonosító adatot. A hangfelvétel a felismerés után nem marad meg.
- A demóban ne vigyen be valós betegadatot.

## Hiba esetén

Ha az AI hibás, félrevezető vagy nem diktált tartalmat ír, ne hagyja jóvá; javítsa, és jelezze a rendelő Molio-felelősének vagy a fejlesztőnek, hogy a hiba kivizsgálható legyen.

Az első AI-funkció használatakor a program egyszer rövid tájékoztatót mutat.

# Páciens-tájékoztató orvosi jóváhagyással

A program minden jóváhagyott kezelésből közérthető összefoglalót készít a páciensnek: mi történt, mire figyeljen otthon, mikor jöjjön legközelebb.

1. Nyisd meg a tájékoztatót a jóváhagyás utáni ablakból, vagy a kartonon a kezelés melletti **tájékoztató** jelzésre kattintva.
2. Olvasd el, és ha kell, javítsd a szöveget.
3. Az orvos a **Orvosként jóváhagyom** gombbal hagyja jóvá. **Jóváhagyás nélkül a tájékoztató nem küldhető ki.**
4. A **Küldés a páciensnek** gombbal küldd el. **(v2.13)** A kezelési összefoglaló csak e-mailben megy, és csak annak, aki e-mail-értesítést kér.

**(v2.10–v2.12)** A páciensnek küldött változat laikus, szakszó nélküli szöveg, amely csak a kiküldéskor, az előnézetben látszik (kartonon: **Páciensnek küldés**; a Teendők → Tájékoztató oldalról is). Hogy alapból mi menjen ki, a **Beállítások → Klinika** kapcsolóin állítható. A záró összesítőben (lásd Mentés és záró összesítő) a tájékoztató egy sor, amely bepipálva a Lezárással elindul.

Ha a jóváhagyott szöveget módosítod, újra jóvá kell hagyni. A demóban a szöveg sablon alapján készül, és a küldés szimulált. A végleges verzióban a vázlatot a mesterséges intelligencia írja a diktálásból, de a jóváhagyás ott is kötelező.

**(v2.13–v2.14)** A páciensnek szóló szöveg közvetlenül megszólítja a pácienst. Ha AI is dolgozott rajta, az alján ez áll: „AI segítségével készült, orvos által jóváhagyva.” A Lezárásban az orvos elolvashatja és szerkesztheti; bepipálva a Lezárás egyben jóváhagyás és küldés, pipa nélkül a Teendők közé kerül jóváhagyásra.

## Jóváhagyásra váró tájékoztatók (v2.4)

Ha a páciens e-mailes értesítést kér, és van e-mail-címe, a kezelés mentése után a tájékoztató a **Teendők → Jóváhagyásra váró tájékoztatók** lapra kerül, az orvos jóváhagyására. Ha ilyen van, a Naptár fölött sáv jelzi („N tájékoztató vár jóváhagyásra”), és a Teendők jelvényében is számolódik.

1. A **Nézet** választóban válaszd ki az orvost (orvosi nézet: jóváhagyhat), vagy az **Asszisztens – csak az állapot** nézetet.
2. Egy sorra kattintva lenyílik a szöveg. Gombok: **Jóváhagyás és küldés** (e-mailben megy ki), **Szerkesztés** / **Szerkesztés kész**, **Nem szükséges** (indoklás nem kötelező, majd megerősítés), **Megnyitás** (a páciens kartonja).
3. Ha 7 napon belül nincs jóváhagyás, a tájékoztató az **Archívum** nézetbe kerül „nem került kiküldésre” állapottal, és nem megy ki. Onnan a **Visszahozás jóváhagyásra** gombbal új, 7 napos határidővel visszahozható (ekkor sem megy ki semmi).

Tömeges jóváhagyás nincs, hogy az orvos valóban elolvassa, mi megy ki. Minden lépés naplózódik. A demóban a küldés szimulált, valódi e-mail nem megy ki.

# Beleegyező nyilatkozat tableten

1. A kezelés képernyőn nyisd le a **Beleegyező nyilatkozat** részt, és kattints a **Nyilatkozat aláíratása tableten** gombra. (Egy korábbi kezeléshez a kartonról is aláíratható.)
2. A program a kiválasztott kezelésből és fogakból előkészíti a szöveget (tömés, gyökérkezelés, foghúzás, korona, implantátum vagy általános sablon). Az orvos aláírás előtt módosíthatja.
3. Az **Átadom aláírásra** gombbal a szöveg nagy betűvel jelenik meg. A páciens bejelöli, hogy megértette, majd ujjal vagy tollal aláír.
4. Az **Aláírás mentése** után a nyilatkozat PDF-ben a csatolmányok közé és a kartonra kerül.

> A demó nyilatkozatai mintaszövegek. Éles használat előtt szakmai és jogi ellenőrzésük szükséges.

# Teendők, emlékeztetők és kontroll-meghívók

A **Teendők** menü (korábban Emlékeztetők) egységes listába gyűjti az asszisztens feladatait: egyeztetendő időpontok (javasolt kezelések), kiküldendő tájékoztatók, esedékes kontrollok, lemondást jelzett időpontok és a páciensek üzenetei; típus, orvos és sürgősség szerint szűrhető. A raktári teendők a Raktár menüben maradnak. **Tájékoztató** csak rögzített időponthoz küldhető (időpont, javasolt kezelések közérthető felsorolása, forrás-kezelés); időpont nélkül kézzel indítható udvarias, **időpont-egyeztetést kérő** üzenet. A küldés a demóban szimulált.

**(v2.10, v2.12)** A kezelés közben diktált következő teendő („két hét múlva kontroll”) Teendőként jelenik meg, időpont-javaslattal; a javaslat az összefoglalóból is elfogadható, és mentéskor lefoglalódik. A Teendők menüponton a kezelendő tételek számjelvénye látszik; a menü színe barack.

**Új teendőtípusok (v2.4):**

- **Időpont-ütközés:** az átfedő időpontok. **Megnyitás** (a naptár napi nézetében kiemelve mutatja az ütköző időpontokat), **Áthelyezés…** (melyik időpontot), **Értesítés kiküldése…** (kinek), **Szándékos átfedés** (például két szék, két asszisztens – a feladat lezárul, a naptárban halványabb jelzés marad).
- **Időpont a beosztáson kívül:** olyan jövőbeli időpont, amely az orvos beosztása szerint rendelési időn kívül esik (és nem sürgős felülbírálással készült): **Áthelyezés** vagy **Értesítés**. Az időpont ablakában is figyelmeztetés látszik.
- **Tájékoztató jóváhagyásra vár:** az orvosnak; az **Elolvasás** gomb a Jóváhagyásra váró tájékoztatók lapot nyitja meg.

## SMS- és e-mail-értesítések (v2.13)

- A páciens adatlapján két kapcsoló van: **SMS-értesítést kér** és **E-mail-értesítést kér**. Új páciensnél az SMS bekapcsolt, ha van telefonszám, az e-mail kikapcsolt. Hiányzó elérhetőségnél a kapcsoló nem használható. A lista és a karton ikonnal jelzi.
- **SMS csak időpont-emlékeztető:** automatikusan, 3 munkanappal az időpont előtt 10:00-kor megy. A rendelő nevét, a dátumot, az időt, az orvost és a lemondás módját tartalmazza, a kezelés nevét nem. Ennél rövidebb idővel foglalt időpontra nem megy. Lemondás telefonon. Az előnézetben látszik a karakter- és a szegmensszám.
- **E-mail:** ugyanez az emlékeztető, valamint az orvos által jóváhagyott, közérthető kezelési összefoglaló.
- Más üzenet (kontroll, időpont-egyeztetés, módosítás) csak e-mailben mehet; e-mail-cím nélkül telefonos teendő lesz.
- Az időponton és a kartonon látszik az emlékeztető állapota (ütemezve, majd „kiküldve (demó)”). A demóban valódi SMS vagy e-mail nem megy ki.

## Időpontok és kockázat

Az **Emlékeztetők** oldal a következő hét időpontjait mutatja: ki kér emlékeztetőt, mikor megy ki, visszaigazolta-e, és mekkora a meg nem jelenés kockázata. A becslés a páciens korábbi kimaradásaiból, késéseiből, a foglalás óta eltelt időből és a visszaigazolásból számol. A magas kockázatú pácienseket érdemes telefonon is megkeresni. A demóban az üzenetek nem mennek ki, csak az előnézet és a szimulált küldés látszik.

## Kontroll-meghívók (recall)

A **Kontroll-meghívók** lap azt mutatja, kinél esedékes a rendszeres ellenőrzés: alapból **fogkő-eltávolítás 6 havonta, állapotfelmérés évente**. Az esedékesség a legutóbbi ilyen kezelés dátumából számolódik.

- **Üzenet:** a meghívó szövegének előnézete.
- **Meghívó:** a meghívó elküldése (a demóban szimulált); a lista jelzi, mikor hívtad meg.
- **Időpont:** azonnali foglalás a megfelelő kezeléssel.

Akinek már van ilyen időpontja, az alapból nem látszik. Az időközök kezeléstípusonként a **Beállítások → Kezelési csomagok** lapon módosíthatók.

# Raktár

A készlet telephelyenként vezetett. A kezelés jóváhagyásakor az anyagok automatikusan levonódnak.

## Készlet és előrejelzés

A **Készlet** lap minden anyagnál mutatja az aktuális készletet a célkészlethez képest, az átlagárat, a következő 60 napban lefoglalt kezelések várható fogyását, a várható elfogyás napját és azt, hogy **legkésőbb mikor kell megrendelni** (elfogyás napja mínusz beszerzési idő). A sorrend sürgősség szerinti: piros = elmúlt vagy 3 napon belül, sárga = 7 napon belül, zöld = ráér.

Egy anyagra kattintva látszik a heti fogyás grafikonja, a gyártási tételek, a beállítások (beszállító, beszerzési idő, célkészlet, diktálási kulcsszavak) és a mozgásnapló.

## Bevételezés és átlagár

A **Bevételezés** gombbal rögzítheted a beérkezett árut: mennyiség, **beszerzési egységár**, dátum, és ahol kötelező, a **gyártási szám (LOT)** és a **lejárat**.

A program **gördülő súlyozott átlagárat** számol. Minden bevételezésnél:

> új átlagár = (meglévő készlet × régi átlagár + új mennyiség × új egységár) ÷ teljes mennyiség

Példa: raktáron van 10 db 1000 Ft-os átlagáron, és beérkezik 10 db 1200 Ft-ért. Az új átlagár (10 × 1000 + 10 × 1200) ÷ 20 = **1100 Ft**. Ha ebből felhasználsz 5 db-ot, a maradék 15 db átlagára továbbra is 1100 Ft, és a következő bevételezés ebből számol tovább.

Ezt az árat használja a program a készletértékhez és a kezelések anyagköltségéhez. A bevételezés ablaka még mentés előtt megmutatja az új átlagárat és a számítást.

## Gyártási szám, lejárat, kiadási sorrend

Az érzéstelenítőknél, a tömőanyagoknál, a lenyomatanyagnál és az implantátumoknál a gyártási szám és a lejárat megadása kötelező (anyagonként beállítható). A kiadás **lejárat szerint** történik: a kezeléskor a program mindig a legkorábban lejáró tételből von le, és ezt a kartonba is beírja.

A **Lejárat és nyomon követés** lap a 90 napon belül lejáró tételeket mutatja. Sárga a jelzés 60, piros 30 nappal a lejárat előtt, **(v2.25)** de mindkettő csak akkor, ha a tétel a várható fogyás alapján addig nem fogy el; a már lejárt tétel mindig piros. A várhatóan elfogyó tétel jelzés nélkül látszik a listában, és a menüpont számjelvényébe sem számít; a napok száma anyagonként állítható, hosszú beszerzési időnél a piros jelzés korábban jön. A közeledő lejárat a Raktár menüpont számjelvényében is megjelenik. A lejárt tétel a **Selejtezés** gombbal vehető le a készletről. **(v2.24)** A rendelési javaslat a lejárt készletet nem számolja.

## Implantátumok és visszahívás

Az implantátum gyártási száma a páciens kartonjába kerül. Ha a gyártó egy tételt visszahív, a **Lejárat és nyomon követés** lapon írd be a gyártási számot: a program kilistázza, kinél, mikor és melyik foghoz használták, és jelzi, ha a raktárban is van még belőle.

## Rendelési javaslat

A **Rendelési javaslat** lap beszállítónként összegyűjti, mit és mennyit érdemes megrendelni. A javasolt mennyiség a célkészlet, a beszerzési időn belül várható fogyás és a már megrendelt mennyiség alapján számolódik.

**A program csak javasol, nem rendel.** A rendelést mindig egy munkatárs adja le a beszállítónál:

1. Kattints a **Rendelőlap és „megrendeltem”** gombra. A mennyiségek átírhatók.
2. A **Rendelőlap másolása** gombbal a szöveg e-mailbe illeszthető.
3. Add le a rendelést (telefon, e-mail, webshop).
4. Írd be, ki adta le, és kattints a **Megrendeltem** gombra. A javaslat ettől nem duplázódik.
5. Amikor az áru megérkezik, a megrendelés soránál lévő **Bevételezés** gombbal vedd fel (egységárral, LOT-tal), majd **zárd le** a megrendelést.

# Karton-PDF (v2.17)

A **PDF ügyfélkarton** éles, kijelölhető és kereshető szöveget ad. Benne van a jóváhagyott szakmai összefoglaló a jelölő sorral; az AI segítségével készült szöveget a fájl géppel olvasható jelöléssel is mutatja („AI-assisted, clinician-approved”). A kartonra mentett leírásban nincsenek benne a váltószavak.

# Sterilizációs napló

A **Sterilizálás** oldalon vezetheted az autokláv-ciklusokat.

- Minden munkanap első ciklusa előtt rögzítsd a **Bowie–Dick-tesztet**. Ha ez hiányzik, a program a naplóban és a kezelés képernyőn is figyelmeztet.
- Az **Új ciklus** gombbal add meg a készüléket, a programot, a kezelőt, a csomagok számát és tartalmát, valamint az indikátorok eredményét (kémiai, Bowie–Dick, biológiai).
- A program minden ciklusnak tételszámot ad (például **S-261117-2**). Ha valamelyik indikátor nem felelt meg, a ciklus „nem felelt meg” jelzést kap, és a csomagjai nem választhatók ki a kezeléshez.
- A kezeléskor kiválasztott tételszám a kartonba kerül. A naplóban egy ciklusra kattintva látszik, kiknél használták a csomagjait.
- A **Napló letöltése** gomb CSV-fájlt ad, amely Excelben megnyitható.

# EESZT és számlázás

Ezek a demóban **szemléltetések**: semmi nem megy ki, és nem készül valódi számla.

## EESZT

A végleges rendszerben a kezelés jóváhagyásakor a program automatikusan beküldi az ellátási eseményt és az ambuláns lapot az Elektronikus Egészségügyi Szolgáltatási Térbe. A demóban a kartonon a kezelés melletti **EESZT** jelzésre kattintva látszik, milyen adatok kerülnének a jelentésbe, és a beküldés szimulálható.

## Számla

A páciens kartonján a nap fejlécében lévő **Számla előkészítése** gomb a nap kezeléseiből összeállítja a tételeket. Megadható a vevő, a fizetési mód (készpénz, bankkártya, átutalás, egészségpénztári kártya) és az egészségpénztár. A végleges rendszerben a számlát a csatolt számlázó program (például Számlázz.hu vagy Billingo) állítja ki és jelenti a NAV-nak. Az áfakezelést a könyvelővel egyeztetve kell beállítani.

# Beállítások

A **Beállítások → Névjegy / Verzió** mutatja a program verzióját („Demó v2.28 – a specifikáció v2.28 alapján készült”), a build idejét és a kódazonosítót, a használt felismerőt és AI-modellt, a diktálás-értelmezés pontossági mérését (tesztkészlet, az előző kiadáshoz képest), itt van a **Frissítés keresése** gomb és a másolható verzióadat (hibabejelentéshez). A teszt- és a demókörnyezetet jelölés különbözteti meg.

- **Súgó és kézikönyv (v2.4):** a Beállítások lap tetején lévő sor a Súgót és a letölthető PDF-kézikönyvet nyitja meg.
- **Klinika:** név, cím, telefon, a naptár első és utolsó sávja (v2.4: a rendelési időt a beosztás adja), a tejfogazat javaslatának korhatára, a ráhagyás hossza, a mintaadatok visszaállítása.
- **Klinika → Beosztás (v2.4):** három rész, felül a megtekintett nap választójával. Időpont csak akkor foglalható, ha az orvos a beosztás szerint rendel; alapbeállítás kedd–péntek 10:00–20:00, ettől napra vagy időszakra el lehet térni. Az asszisztens- és a recepciós-beosztás nem tilt, csak jelez. A demóban mindenki szerkesztheti.
- **Rendelő (alaprajz):** a rendelők minta-alaprajza a hozzájuk rendelt orvosokkal, rendelési idejükkel és asszisztenseikkel, a recepciós pult és a váróterem. Jelzi, ha nincs recepciós, vagy egy asszisztens egyszerre két helyen van. Alatta a rendelőszobák és a várótermek listája (név átírható, **+ Rendelőszoba**, **+ Váróterem**).
- **Orvosok és asszisztensek:** orvosonként név, naptárszín, rendelő, aktív/inaktív, az asszisztensek kijelölése, a **Heti sablon szerkesztése** és a **Napi eltérések** két hétre (egy napra koppintva: időszakok megadása, **Vissza az alapbeosztásra**, **Nincs rendelés**, **Mentés**). Az adott napra asszisztens választható; jelzés, ha egy rendelési napon nincs asszisztens. **+ Orvos hozzáadása**, az asszisztensek listája (**+ Asszisztens**).
- **Recepció:** ki mikor ül a recepciós pultnál: heti sablon és napi eltérés, alatta a lefedettség (van-e a rendelési időben recepciós).
- A **Beosztás → Rendelő (alaprajz)** részben új rendelő vehető fel (automatikus sorszámozott névvel, pl. „3. rendelő”, átírható), a rendelő, a váróterem és az egyéb helyiségek a **Törlés** gombbal törölhetők (megerősítéssel). Ha a rendelőhöz orvos vagy jövőbeli időpont tartozik, előbb át kell rendelni; ha csak múltbeli adat kapcsolódik hozzá, törlés helyett inaktiválható (az alaprajzról és a választókból eltűnik, a múltbeli adatokban megmarad).
- **Értesítések:** az alapértelmezett emlékeztető és az SMS-, e-mail-sablonok előnézettel.
- **Kezelési csomagok:** kezeléstípusonként az alapidő, a ráhagyás, a díj (tömésnél felszínszám szerint), a kontroll-meghívó időköze, a beleegyező nyilatkozat sablonja, a szín, a diktálási kulcsszavak és az anyagcsomag (alkalmanként, foganként vagy felszínenként). 
- **Diktálás (v2.3):** felismerő-választó (pontos / alap), élő előnézet, zajszűrés, hasonlósági érzékenység, AI-értelmezés kapcsoló, az AI hozzáadott értéke és az „Így diktálj” súgó.
- **Parodontális státusz (v2.12):** kapcsoló; kikapcsolva a Paro-státusz mód és a kartonon a parodontális kártya nem jelenik meg.
- **Klinika – tájékoztató (v2.10):** kapcsolók arra, hogy a páciensnek küldendő tájékoztatóból mi legyen alapbeállítás.
- **Diktálás (v2.7–v2.11):** a **Tanult javítások** listája (az első javítás után „Tanult javaslat”, a második egyező javítás után automatikus szabály) egyenként törölhető.
- **Diktálás (v2.4, egyszerű nézet):** a fogorvosoknak szóló változatban a lapon csak az **AI-értelmezés** kapcsolója (alapból bekapcsolva), a **Rövidítéseim** (lásd Rövidítések), a **Tanult javítások** és **Tanult értelmezések**, valamint az **Így diktálj** súgó látszik, a **Diktálás betanítása** indításával. A felismerés technikai beállításai rögzítettek.
- **Díjlista (v2.19):** a díjlista csoportonként látszik, a nem végzett csoportok kikapcsolhatók.
- **Finanszírozás alapértéke (v2.26):** magán vagy NEAK; a kezelés Jelentés füle ezt veszi alapul.
- **Névjegy (v2.13):** verziónként egy sor foglalja össze az újdonságokat.
- **Diktálás betanítása:** hangpróba szakaszonként, visszajelzés, javaslatok egyenkénti jóváhagyása, előzmények – részletesen a „Diktálás betanítása – lépésről lépésre” fejezetben.
- **Kódtáblák és szinonimák:** szinonimatábla, kódtáblák, a **fogazati státusz felismerési szótára** (korábban a Kezelési csomagoknál), a diktálási **alapszótár**, **személyes javítások**, kitaláció-szűrő, **ismeretlen kifejezések** (egy lépésben hozzárendelhetők), összeférhetőségi szabályok, tanult szabályok és a javítási napló.
- **Anyag-törzsadatok:** anyagcsoportok és anyagok, beszállító, beszerzési idő, átlagár, célkészlet.
- **Kapcsolatok:** az EESZT, a számlázó program és a mesterséges intelligencia bekötésének leírása (a demóban szemléltetés).

# Gyakori kérdések

**Mi az az „Új verzió érhető el” ablak? (v2.3, v2.19)** Új kiadás jelent meg. Az **OK** gombra az oldal újratöltődik; a folyamatban lévő diktálást előtte piszkozatba mentjük, és utána felajánljuk a folytatást. Kezelés közben egy sáv jelzi a **Frissítés** gombbal. A program indításakor az új verzió magától betöltődik.

**Miért nem látom a másik gépen rögzített adatot?** A demó az adatokat csak abban a böngészőben tárolja, ahol rögzítetted. A végleges rendszerben az adatok központi adatbázisban lesznek.

**Nem működik a diktálás.** Ellenőrizd, hogy a böngésző engedélyt kapott-e a mikrofonhoz, és hogy van-e internetkapcsolat (a beszédfelismeréshez szükséges). Firefoxban nincs beszédfelismerés; ott gépeld be a szöveget. **(v2.4)** Hálózat nélkül a Diktálás gomb inaktív; a kezelés ilyenkor kézzel rögzíthető.

**Miért nem tudok egy sávra időpontot foglalni? (v2.4)** A csíkozott sáv az orvos beosztásán kívül esik. A beosztás a Beállítások → Klinika → Beosztás részben módosítható; sürgős esetben a foglalás ablakában indoklással felülbírálható.

**Elírtam egy anyagmennyiséget a jóváhagyás után.** Nyisd meg a kezelést a kartonon a **Szerkesztés** gombbal, javítsd, és hagyd jóvá újra. A raktár a különbözettel korrigál.

**Miért más az anyag ára, mint a legutóbbi számlán?** A program átlagárat használ: a különböző áron beérkezett tételek súlyozott átlagát. A legutóbbi beszerzési ár az anyag adatlapján külön is látszik.

**Hogyan kezdhetem elölről a kipróbálást?** Beállítások → Klinika → Visszaállítás alaphelyzetbe.

# Verziótörténet

## 2.28

Main-kiadás, 2026. december 25. A v2.13–v2.28 újdonságai:

- v2.13: AI által írt szöveg jelölése (✦) és jóváhagyása, szakmai összefoglaló a kartonba, AI-tájékoztató; SMS- és e-mail-kapcsolók, időpont-emlékeztető.
- v2.14: egy diktálásban kezelés, státusz és paró; a törlés visszavonása helyreállít; a páciensnek szóló szöveg megszólít; lezárt kezelés összefoglalója átírható.
- v2.15: a diktált fogállapot nem kezelés; a fog nélkül tervezett tömés a diktált foggal töltődik ki.
- v2.16: Állapotfelmérés tétel csak kérésre; a nézetváltó szavak nem kerülnek a szövegbe.
- v2.17: fogszín a tételen; egysoros lelet; levont mennyiség a tételkártyán; kereshető karton-PDF.
- v2.18: ismételt diktálásnál is rögzülő fogállapotok; az AI-összefoglaló magától frissül.
- v2.19: 117 tételes díjlista csoportos kezelésválasztóval; tagadás, felsorolt fogak, önjavítás megértése; megbízhatóbb verziófrissítés.
- v2.20: új anyag jelzése és felvétele; szinonimák; a kompozit színe követi a fogszínt.
- v2.21: a kimondott anyag megerősítés nélkül bekerül; kevesebb fölösleges kérdés.
- v2.22: híd a pótolt foggal; ideiglenes korona és sebvarrás külön tétel; több fogszín egy mondatban.
- v2.23: hibajavítások a következő ülésre mondott kezelésnél, a hídnál és a varratoknál.
- v2.24: lejárt tételből nincs automatikus levonás; lejárati előjelzés, selejtezés.
- v2.25: a diktálás utáni kérdések egy helyen; „Tisztázandó” tétel pótlása; pontosabb lejárati jelzés.
- v2.26: Jelentés fül (diagnózis, kezelési kód); hangzás és AI alapján felajánlott javaslatok.
- v2.27: a ki nem használt elhangzott adat a „Nem értettem” sorba kerül; pontosabb diktálás-értelmezés.
- v2.28: a „Mégse” három választása (Törlés, Kilépés, piszkozat marad, Vissza); bölcsességfog fogszám és fokozat rákérdezéssel.

## 2.12

Main-kiadás, 2026. december 10. A v2.7–v2.12 újdonságai:

- Kezelés indításakor az időpont tervezett tételei, fogai és anyagai „tervezett” állapotban előtöltődnek (Elvégezve / Nem történt meg / Elhalasztva); a készlet csak mentéskor csökken (v2.7).
- Pontosabb fogszám-felismerés: „fog 36”, tördelten hallott szám, „jobb fent hatos”; eltérő hallásnál „Melyik fog?” kérdés; a pontos felismerő hibája esetén a böngészőé veszi át (v2.7–v2.9).
- Új diktálható kezelések (röntgen, varratszedés, konzultáció, lenyomat, ideiglenes tömés, vezetéses érzéstelenítés, korona rögzítése…), fogtartomány, állapot kezelés közben, következő teendő időpont-javaslattal; életszerűségi ellenőrzés és egy koppintásos visszakérdezés (v2.10–v2.11).
- Vegyes kezelési összefoglaló: sablonos tényrész, jelölt (✦) mondatok, ✕ Töröl és helyben szerkesztés; „Hiányzik:” sor; a páciensnek szóló laikus változat az előnézetben (v2.10–v2.11).
- Öntanulás („Tanult javaslat”, automatikus szabály) és összevetés a kartonnal (korábbi kezelés, gyógyszer-figyelmeztetés) (v2.10–v2.11).
- Záró összesítő a Mentéskor: karton, készlet, következő időpont, recall, tájékoztató egy Lezárás gombbal (v2.12).
- Parodontális státusz diktálással, diagrammal és összevetéssel; kikapcsolható a Beállításokban (v2.12).
- Kevesebb szöveg: ⓘ súgójelek, a demó-sáv csak egyszer, számjelvények a Raktár és a Teendők menüponton (v2.12).
- Kezelés képernyő: Fog-panel, két oszlop, + Tétel és 🗑 törlés visszavonással, az anyagok automatikus követése, egységes + Hozzáad gombok; tömör „Mai páciensek” lista (v2.12).
- A kezelési tételek fölötti gombsor megszűnt; pasztell színek a kezelés részeinél (v2.8, v2.7).

## 2.6

- Pontosabb diktálás: a program a két felismerő közül azt a szöveget használja, amelyikből több fogászati adatot ért meg; a felismerő előre megkapja a mai tervezett kezelés, fog és anyagok nevét; fogszám előtt a „fok” „fog”-nak értendő.
- Csak a rendeléshez kapcsolódó beszéd kerül feldolgozásra: a páciens panasza és az orvos tanácsa megmarad, a többi szakasz nem mentődik („N szakasz kiszűrve” jelzés).
- A kezelési csomagból el nem hangzott anyag csak javaslat: „Hozzáadom” / „Mind hozzáadása”; ötszöri elvetés után „Ne javasold többé”.
- Kezelési összefoglaló (tervezet) a jóváhagyott tételekből: panasz, lelet, elvégzett kezelés, anyagok, tanács, következő lépés; a szokásostól eltérő anyagfelhasználásra „✦ AI-javaslat” mondat (Elfogad · Átír · Töröl); a páciensnek csak kapcsolóval.
- Hibajavítás: a hangerőjelzés a csendre nem ír „halk”-at (B-021); a „milliliter” és az „ml” azonos, a szövegben „ml” jelenik meg (B-022).

## 2.5

- Hibajavítás (B-008): a main ágon az oldal nem frissül magától; az új verziót mindig a felugró ablak jelzi, újratöltés csak az OK után.
- „Diktálás betanítása – lépésről lépésre” fejezet a Súgóban és a kézikönyvben; „Hogyan használd?” útmutató és döntési kérdés a betanítás képernyőn.
- Rendelő, váróterem és egyéb helyiség törlése a Klinika → Beosztás → Rendelő (alaprajz) részben; inaktiválás múltbeli adatnál.
- Értelmezési javítások tanulása és mérése („Korábbi javításod alapján” jelölés, visszavonás, összesítő a Tanult szabályok fülön).
- Hibajavítás (B-015): az alaprajz rács elrendezésű, az elemek tetszőleges számú rendelőnél sem csúsznak egymásra.

## 2.4

- Egyszerű, rögzített beállítású diktálás a fogorvosnak; automatikus váltás a böngésző szövegére, ha a pontos felismerés nem ad használható szöveget; hálózat nélkül a diktálás nem indul, kapcsolatvesztésnél újrapróbálás.
- „Mai feladat” összefoglaló a diktálás gomb mellett, „nem történt meg” jelöléssel; kezelés indítása a páciens kartonjáról.
- Az ellenőrzés a „Diktálás és jegyzet” részben; csak a kockázatos eltérés kérdez (⚠), a kisebb AI-eltérés halvány jelzés; AI-értelmezés alapból bekapcsolva.
- Öntanuló javítások központi mentéssel, első alkalmazáskor jelöléssel és visszavonással; személyes rövidítések (Rövidítéseim), ajánlással.
- Érthetőbb „Diktálás betanítása” szakaszonkénti visszajelzéssel és szavas minősítéssel.
- Naptár: ütköző időpontok egymás mellett, ütközés-sáv és „Időpont-ütközés” teendő; azonos páciens átfedő időpontjánál összevonás egy időponttá; törlés és lemondás a szerkesztő ablakban és a karton Kezelések során, a tételek sorsának választásával.
- Jóváhagyásra váró tájékoztatók az orvosnak, 7 napos határidővel, Archívummal; állapotjelzés a kartonon.
- Beállítások → Klinika → Beosztás: alaprajz, orvosok és asszisztensek, recepció; a foglalás a beosztáshoz kötve, sürgős felülbírálással.
- A Súgó és kézikönyv a Beállításokból érhető el; a fejléc rendelői adatsora megszűnt.

## 2.3

- Pontosabb diktálás: szerveroldali Whisper-felismerés szakszó-listával, élő előnézet, felvétel- és hangerőjelző, zajszűrés, kitaláció-szűrő, tartalék felismerő.
- Diktálási alapszótár, ismeretlen kifejezések gyűjtése, hasonlóság szerinti egyeztetés, ellenőrzés az előjegyzett kezeléssel és a fogtérképpel.
- Javítási napló, „Nem ezt mondtam” jelzés, tanuló szabályok; Diktálás betanítása és személyes javítások; kísérleti AI-értelmezés.
- A fogazati státusz felismerési szótára a Kódtáblák és szinonimák alatt; kiszerelés-változatok az anyagoknál.
- Csatornaválasztó gombok a tájékoztató- és emlékeztető-küldésben (SMS / e-mail).
- Foglalás: az időtartam a kezelés hossza (ráhagyás pluszban), figyelmeztetés és megerősítő ablak 7 napon belüli másik időpontnál.
- Új verzió felugró ablak a main ágon, piszkozatmentéssel.

## 2.2

- Figyelmeztetés a páciens meglévő, azonos napi és 7 napon belüli időpontjaira foglaláskor.
- Időpont törlése okkal, 30 napos visszaállítással; tételek áthelyezése és időpontok összevonása.
- Verziójelzés és „Frissítés keresése”, teszt/demó jelölés, másolható verzióadatok.
- Diktálás azonnali előnézete, csak a ⚠ sorok megerősítésével; mentéskor véglegesül a készletlevonás; 7 napos piszkozat.
- Kötelező kezelő orvos új páciensnél, váltáskor az időpontok átvitele.
- Javasolt kezelés forrásvizitje; több javasolt tétel egy időponton, részleges ütemezéssel és határidő-figyelmeztetéssel.
- Tájékoztató üzenet rögzített időponthoz, udvarias egyeztetést kérő üzenet, egységes Teendők menü.

## 2.0

- Raktár: bevételezés egységárral és gördülő súlyozott átlagárral; gyártási szám (LOT) és lejárat; kiadás lejárat szerint; lejáró tételek; rendelési javaslat beszállítónként (a rendelést munkatárs adja le); implantátum-nyomonkövetés és keresés gyártási számra.
- Digitális beleegyező nyilatkozat tableten aláírva, PDF a kartonba.
- Közérthető páciens-tájékoztató, amely csak orvosi jóváhagyás után küldhető.
- Kontroll-meghívók (recall).
- Sterilizációs napló, a műszercsomag tételszáma a kartonban.
- EESZT-jelentés és számla előkészítése (szemléltetés).
- Letölthető felhasználói kézikönyv, amely minden új kiadással frissül.

## 1.0

- Naptár két orvossal, ráhagyási idő, emlékeztetők és meg nem jelenési kockázat.
- Ügyfélkarton egészségügyi figyelmeztetéssel, fogazatváltással, ívelt fogtérképpel, PDF-kartonnal.
- Kezelés diktálással: fogszám, felszínek, bővítés kezelés közben, anyagjavaslat, díj; fogazati státusz diktálással; csatolmányok.
- Raktár: készlet, automatikus levonás, 60 napos előrejelzés, rendelési határidő.

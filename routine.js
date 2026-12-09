/* Adonis – persönliche Routine.
   Jeder Schritt prüft Steckbrief, Bewertungen und eingeordnete Probleme
   und gibt zurück, ob er heute dazugehört, warum, wie wichtig (prio 0–100) und wie genau. */
window.AD = window.AD || {};

/* ---------- Steckbrief ---------- */
AD.PROFILE = [
  {k: 'skin', n: 'Hauttyp', h: 'Wie fühlt sich deine Haut mittags an, ohne Creme?', o: [['normal', 'Normal'], ['fettig', 'Fettig, glänzt'], ['trocken', 'Trocken, spannt'], ['misch', 'Mischhaut (T-Zone fettig)'], ['empf', 'Empfindlich, rötet schnell']]},
  {k: 'beard', n: 'Bart', male: true, o: [['glatt', 'Glatt rasiert'], ['stoppeln', 'Stoppeln (1–3 mm)'], ['kurz', 'Kurzer Bart (3–15 mm)'], ['voll', 'Vollbart'], ['kaum', 'Wächst kaum']]},
  {k: 'hair', n: 'Haare', o: [['kurz', 'Kurz'], ['mittel', 'Mittel'], ['lang', 'Lang'], ['glatze', 'Glatze / rasiert']]},
  {k: 'loss', n: 'Haarausfall', o: [['nein', 'Keiner'], ['beginnend', 'Beginnend'], ['deutlich', 'Deutlich'], ['behandlung', 'In Behandlung']]},
  {k: 'makeup', n: 'Make-up oder getönte Creme', female: true, o: [['nein', 'Nein'], ['manchmal', 'Manchmal'], ['taeglich', 'Täglich']]},
  {k: 'wake', n: 'Aufstehen', type: 'time', def: '07:00'},
  {k: 'sleep', n: 'Schlafen gehen', type: 'time', def: '23:00'},
  {k: 'tAm', n: 'Zeit morgens', o: [['5', '5 Min.'], ['10', '10 Min.'], ['20', '20 Min.']]},
  {k: 'tPm', n: 'Zeit abends', o: [['5', '5 Min.'], ['10', '10 Min.'], ['20', '20 Min.']]},
  {k: 'outdoor', n: 'Viel draußen (Arbeit, Sport)', o: [['nein', 'Nein'], ['ja', 'Ja']]},
  {k: 'screen', n: 'Viel Bildschirm oder Handy', o: [['nein', 'Nein'], ['ja', 'Ja, mehrere Stunden']]},
  {k: 'coffee', n: 'Kaffee, Tee oder Rotwein täglich', o: [['nein', 'Nein'], ['ja', 'Ja']]},
  {k: 'smoke', n: 'Rauchen', o: [['nein', 'Nein'], ['ja', 'Ja']]},
  {k: 'alcohol', n: 'Alkohol', o: [['selten', 'Selten'], ['wochenende', 'Am Wochenende'], ['oft', 'Mehrmals pro Woche']]}
];
AD.PROFILE_DEF = {skin: '', beard: '', hair: '', loss: '', makeup: 'nein', wake: '07:00', sleep: '23:00', tAm: '10', tPm: '10', outdoor: 'nein', screen: '', coffee: 'nein', smoke: 'nein', alcohol: 'selten'};
AD.SLOTS = {am: 'Morgens', day: 'Über den Tag', pm: 'Abends', due: 'Fällig'};
AD.DOW = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/* Abendlicher Wirkstoffplan: Retinoid langsam steigern, Säure nie am selben Abend.
   Rückgabe pro Wochentag (0 = Montag): 'ret' | 'bha' | 'rest' */
AD.activePlan = c => {
  const wantRet = c.issue('haut', 'akne') || c.issue('haut', 'poren') || c.bad('haut', 'narben') || c.issue('haut', 'falten') || c.bad('haut', 'textur') || c.bad('haut', 'pigment');
  const wantBha = c.issue('haut', 'poren') || c.bad('haut', 'akne');
  const sens = c.p.skin === 'empf' || c.p.skin === 'trocken' || c.bad('haut', 'rot');
  const plan = Array(7).fill('rest');
  if (wantRet) {
    const w = c.wk('retinoid');
    const days = w <= 2 ? [0, 3] : w <= 4 ? [0, 2, 4] : sens ? [0, 2, 4] : [0, 2, 4, 6];
    days.forEach(d => plan[d] = 'ret');
  }
  if (wantBha) {
    const free = [1, 5, 3, 6].filter(d => plan[d] === 'rest');
    free.slice(0, sens ? 1 : 2).forEach(d => plan[d] = 'bha');
  }
  return {plan, wantRet, wantBha, sens, week: wantRet ? c.wk('retinoid') : 0};
};

AD.STEPS = [
  /* ---------- Morgens ---------- */
  {id: 'tonguec', slot: 'am', ord: 2, min: 1, area: 'zaehne', n: 'Zunge reinigen, Wasser trinken',
    when: c => c.issue('zaehne', 'atem') ? {why: 'Atem als Problem eingeordnet', prio: 70} : {why: 'Basis für frischen Atem', prio: 25}},
  {id: 'shave', slot: 'am', ord: 4, min: 4, area: 'grooming', n: 'Rasieren: scharfe Klinge, mit dem Strich, danach kalt abspülen',
    when: c => !c.f && c.p.beard === 'glatt' ? {why: 'Du trägst keinen Bart', prio: 55, d: c.issue('haut', 'rot') || c.p.skin === 'empf' ? 'Bei Rötungen: nur jeden 2. Tag, mit Rasiergel statt Schaum.' : ''} : null},
  {id: 'cold', slot: 'am', ord: 6, min: 2, area: 'augen', n: 'Kalte Kompresse oder kalte Löffel auf die Augen, 2 Min.',
    when: c => c.issue('augen', 'ringe') || c.bad('fett', 'wasser') ? {why: 'Schwellungen/Augenringe eingeordnet', prio: c.bad('augen', 'ringe') ? 50 : 30} : null},
  {id: 'clean_am', slot: 'am', ord: 10, min: 2, area: 'haut',
    n: c => c.bad('haut', 'akne') ? 'Gesicht mit Benzoylperoxid-Waschgel 5 % waschen, 1–2 Min. einwirken lassen' : (c.p.skin === 'fettig' || c.p.skin === 'misch') ? 'Gesicht mit mildem Gel-Reiniger waschen' : 'Gesicht nur mit lauwarmem Wasser abspülen',
    when: c => c.bad('haut', 'akne') ? {why: 'Akne als Problem eingeordnet', prio: 85, d: 'Als Waschgel wirkt BPO genauso gut wie als Creme, reizt aber weniger. Bleicht Handtücher – weißes Handtuch nehmen.'} : {why: c.p.skin === 'fettig' || c.p.skin === 'misch' ? 'Hauttyp ' + (c.p.skin === 'fettig' ? 'fettig' : 'Mischhaut') : 'Hauttyp ' + (c.p.skin || 'normal') + ': morgens reicht Wasser', prio: 60}},
  {id: 'serum_am', slot: 'am', ord: 20, min: 1, area: 'haut',
    n: c => c.p.skin === 'empf' || c.issue('haut', 'rot') ? 'Niacinamid-Serum (5 %) einmassieren' : 'Vitamin-C-Serum (10–15 %) einmassieren',
    when: c => c.issue('haut', 'pigment') || c.issue('haut', 'rot') || c.issue('haut', 'falten') ? {why: [c.issue('haut', 'pigment') && 'Flecken', c.issue('haut', 'rot') && 'Rötungen', c.issue('haut', 'falten') && 'Hautalterung'].filter(Boolean).join(', ') + ' eingeordnet', prio: c.bad('haut', 'pigment') || c.bad('haut', 'rot') ? 65 : 40} : null},
  {id: 'moist_am', slot: 'am', ord: 30, min: 1, area: 'haut',
    n: c => ({fettig: 'Leichtes, ölfreies Feuchtigkeitsgel', trocken: 'Reichhaltige Creme mit Ceramiden', misch: 'Leichtes Gel, Wangen ruhig etwas mehr', empf: 'Parfümfreie, beruhigende Creme'})[c.p.skin] || 'Leichte Feuchtigkeitscreme',
    when: c => ({why: 'Hauttyp ' + ({fettig: 'fettig', trocken: 'trocken', misch: 'Mischhaut', empf: 'empfindlich'}[c.p.skin] || 'normal'), prio: c.p.skin === 'trocken' || c.p.skin === 'empf' ? 75 : 55})},
  {id: 'spf', slot: 'am', ord: 40, min: 1, area: 'haut', n: c => 'Sonnenschutz LSF 50 – zwei Fingerlängen für Gesicht und Hals' + (c.p.skin === 'fettig' ? ' (Fluid, matt)' : ''),
    when: c => ({why: 'Wichtigster Schritt gegen Hautalterung und Flecken', prio: 100})},
  {id: 'lip_am', slot: 'am', ord: 45, min: 1, area: 'lippen', n: 'Lippenpflege mit LSF',
    when: c => c.issue('lippen', 'pflege') || c.p.outdoor === 'ja' ? {why: c.issue('lippen', 'pflege') ? 'Lippen als Problem eingeordnet' : 'Viel draußen', prio: c.bad('lippen', 'pflege') ? 55 : 30} : null},
  {id: 'beardcare', slot: 'am', ord: 50, min: 2, area: 'grooming',
    n: c => c.p.beard === 'voll' ? 'Bartöl einarbeiten, Bart bürsten und in Form bringen' : 'Bart mit etwas Bartöl oder Balsam bürsten',
    when: c => !c.f && (c.p.beard === 'kurz' || c.p.beard === 'voll') ? {why: 'Du trägst Bart', prio: c.issue('grooming', 'bart') ? 55 : 35} : null},
  {id: 'style', slot: 'am', ord: 55, min: 3, area: 'haare',
    n: c => ({kurz: 'Haare stylen: handtuchtrocken, erbsengroß Paste oder Clay', mittel: 'Haare föhnen (Volumen am Ansatz), dann wenig Paste oder Salzspray', lang: 'Haare föhnen oder lufttrocknen lassen, Leave-in in die Spitzen'})[c.p.hair] || 'Haare stylen',
    when: c => c.p.hair && c.p.hair !== 'glatze' ? {why: c.issue('haare', 'frisur') ? 'Frisur als Problem eingeordnet' : 'Haarlänge ' + c.p.hair, prio: c.issue('haare', 'frisur') ? 60 : 35} : null},
  {id: 'scalp_spf', slot: 'am', ord: 42, min: 1, area: 'haut', n: 'Sonnenschutz auch auf Kopfhaut und Ohren',
    when: c => c.p.hair === 'glatze' && c.p.outdoor === 'ja' ? {why: 'Glatze und viel draußen', prio: 70} : null},
  {id: 'brows_am', slot: 'am', ord: 58, min: 1, area: 'augen', n: 'Augenbrauen mit Bürste oder etwas Gel in Form bringen',
    when: c => c.issue('augen', 'brauen') ? {why: 'Brauen eingeordnet', prio: 25} : null},

  /* ---------- Über den Tag ---------- */
  {id: 'water', slot: 'day', ord: 10, min: 0, area: 'fett', n: c => (c.p.outdoor === 'ja' ? '3' : '2,5') + ' l Wasser, Flasche sichtbar hinstellen',
    when: c => ({why: c.bad('fett', 'wasser') ? 'Wassereinlagerungen eingeordnet' : 'Basis', prio: c.bad('fett', 'wasser') ? 70 : 45})},
  {id: 'chin_tuck', slot: 'day', ord: 20, min: 2, area: 'profil',
    n: c => c.bad('profil', 'kopf') || c.p.screen === 'ja' ? 'Chin Tucks 3 × 10, verteilt: morgens, mittags, abends' : 'Chin Tucks 3 × 10',
    when: c => ({why: c.bad('profil', 'kopf') ? 'Kopfhaltung als Problem eingeordnet' : c.p.screen === 'ja' ? 'Viel Bildschirm' : 'Basis für Haltung und Profil', prio: c.bad('profil', 'kopf') ? 85 : c.p.screen === 'ja' ? 60 : 35})},
  {id: 'posture', slot: 'day', ord: 25, min: 0, area: 'profil', n: 'Bildschirm auf Augenhöhe, jede volle Stunde aufrichten und Schultern zurück',
    when: c => c.p.screen === 'ja' ? {why: 'Viel Bildschirm oder Handy', prio: c.issue('profil', 'kopf') || c.issue('profil', 'schultern') ? 65 : 40} : null},
  {id: 'tongue', slot: 'day', ord: 30, min: 0, area: 'kiefer', n: 'Zunge flach am Gaumen, Lippen zu, durch die Nase atmen',
    when: c => ({why: c.issue('lippen', 'schluss') || c.issue('lippen', 'atmung') ? 'Mundschluss/Nasenatmung eingeordnet' : 'Basis', prio: c.issue('lippen', 'schluss') || c.issue('lippen', 'atmung') ? 60 : 25, d: 'Ehrlich: Am Knochen ändert das bei Erwachsenen kaum etwas, aber Kontur und Mundschluss wirken straffer.'})},
  {id: 'spf_re', slot: 'day', ord: 40, min: 1, area: 'haut', n: 'Sonnenschutz nach 2 Stunden draußen erneuern',
    when: c => c.p.outdoor === 'ja' ? {why: 'Viel draußen', prio: c.issue('haut', 'pigment') ? 75 : 55} : null},
  {id: 'nopick', slot: 'day', ord: 45, min: 0, area: 'haut', n: 'Hände weg vom Gesicht, nicht drücken',
    when: c => c.issue('haut', 'akne') ? {why: 'Akne eingeordnet', prio: 60, d: 'Drücken erzeugt Narben und dunkle Flecken, die Monate bleiben.'} : null},
  {id: 'deficit', slot: 'day', ord: 50, min: 0, area: 'fett', n: 'Kaloriendefizit ~400 kcal, Protein zu jeder Mahlzeit',
    when: c => c.bad('fett', 'kf') || (c.r('fett') !== null && c.r('fett') <= 5) || c.bad('kiefer', 'definition') || c.bad('kiefer', 'doppel') ? {why: 'Gesichtsfett/Kieferlinie eingeordnet: größter Hebel', prio: 80, d: 'Ziel 0,5–1 % Körpergewicht pro Woche. Gewicht und Körperfett trägst du in Herakles ein.'} : null},
  {id: 'steps', slot: 'day', ord: 55, min: 0, area: 'fett', n: '8.000–10.000 Schritte',
    when: c => c.issue('fett', 'kf') ? {why: 'Körperfett eingeordnet', prio: 50} : null},
  {id: 'stain', slot: 'day', ord: 60, min: 0, area: 'zaehne', n: 'Nach Kaffee, Tee oder Rotwein Wasser nachtrinken',
    when: c => c.p.coffee === 'ja' ? {why: 'Täglich Kaffee/Tee', prio: c.issue('zaehne', 'farbe') ? 55 : 30} : null},
  {id: 'smile', slot: 'day', ord: 70, min: 2, area: 'ausdruck', n: '2 Min. Lächeln vor dem Spiegel: Augen lachen mit',
    when: c => c.issue('zaehne', 'laecheln') || c.issue('ausdruck', 'foto') || (c.r('ausdruck') !== null && c.r('ausdruck') <= 5) ? {why: 'Lächeln/Ausdruck eingeordnet', prio: 40} : null},
  {id: 'restface', slot: 'day', ord: 72, min: 0, area: 'ausdruck', n: 'Resting Face: Stirn locker, Kiefer locker, Unterlider leicht gespannt',
    when: c => c.issue('ausdruck', 'rest') || c.issue('ausdruck', 'blick') || c.issue('augen', 'blick') ? {why: 'Ausdruck eingeordnet', prio: 40} : null},
  {id: 'smoke', slot: 'day', ord: 5, min: 0, area: 'haut', n: 'Heute mindestens 2 Zigaretten weniger als gestern',
    when: c => c.p.smoke === 'ja' ? {why: 'Du rauchst', prio: 90, d: 'Ehrlich: Rauchen ist einer der stärksten Beschleuniger für Falten, fahle Haut, gelbe Zähne und Haarausfall. Jede Zigarette weniger zählt.'} : null},

  /* ---------- Abends ---------- */
  {id: 'nosalt', slot: 'pm', ord: 2, min: 0, area: 'fett', n: 'Ab 19 Uhr wenig Salz, kein Alkohol',
    when: c => c.bad('fett', 'wasser') || c.issue('augen', 'ringe') || c.p.alcohol === 'oft' ? {why: c.p.alcohol === 'oft' ? 'Alkohol mehrmals pro Woche' : 'Schwellungen eingeordnet', prio: 55} : null},
  {id: 'clean_pm', slot: 'pm', ord: 10, min: 2, area: 'haut',
    n: c => c.p.makeup === 'taeglich' || c.p.makeup === 'manchmal' || c.p.outdoor === 'ja' ? 'Doppelt reinigen: erst Reinigungsöl oder Mizellenwasser, dann milder Reiniger' : 'Gesicht mit mildem Reiniger waschen',
    when: c => ({why: c.p.makeup && c.p.makeup !== 'nein' ? 'Make-up' : 'Entfernt Sonnenschutz und Talg', prio: 90})},
  {id: 'active', slot: 'pm', ord: 20, min: 1, area: 'haut',
    n: c => { const a = AD.activePlan(c), t = a.plan[c.dow]; return t === 'ret' ? 'Retinoid: erbsengroße Menge auf trockene Haut (Augen und Mundwinkel aussparen)' : t === 'bha' ? 'Salicylsäure (BHA 2 %) auf Stirn, Nase, Kinn' : 'Kein Wirkstoff heute – Erholungsabend für die Hautbarriere'; },
    when: c => { const a = AD.activePlan(c); if (!a.wantRet && !a.wantBha) return null; const t = a.plan[c.dow];
      return {why: 'Wirkstoffplan: ' + (a.wantRet ? 'Retinoid' : '') + (a.wantRet && a.wantBha ? ' + ' : '') + (a.wantBha ? 'BHA' : '') + (a.wantRet ? ' · Eingewöhnung Woche ' + Math.min(a.week, 5) + (a.week >= 5 ? '+' : '') : ''), prio: t === 'rest' ? 20 : 80, rest: t === 'rest',
        d: t === 'ret' ? 'Zum Start Retinal oder Retinol aus der Drogerie; stärker wirken Adapalen/Tretinoin vom Hautarzt. Kribbeln und leichte Schuppung in den ersten Wochen sind normal. Ohne täglichen Sonnenschutz nicht anwenden.' : t === 'bha' ? 'Nie am selben Abend wie das Retinoid.' : ''}; }},
  {id: 'moist_pm', slot: 'pm', ord: 30, min: 1, area: 'haut',
    n: c => c.p.skin === 'trocken' || c.p.skin === 'empf' ? 'Reichhaltige Creme mit Ceramiden' : 'Feuchtigkeitscreme',
    when: c => ({why: 'Repariert die Hautbarriere über Nacht', prio: c.p.skin === 'trocken' || c.p.skin === 'empf' ? 75 : 60})},
  {id: 'minox', slot: 'pm', ord: 35, min: 2, area: 'haare', n: 'Minoxidil auf die Kopfhaut (nach ärztlicher Absprache)',
    when: c => c.p.loss === 'behandlung' || ((c.p.loss === 'beginnend' || c.p.loss === 'deutlich' || c.bad('haare', 'dichte')) && c.p.hair !== 'glatze') ? {why: c.p.loss === 'behandlung' ? 'Du bist in Behandlung' : 'Haarausfall angegeben', prio: 75, d: c.p.loss === 'behandlung' ? '' : 'Erst mit dem Hautarzt besprechen. Ehrlich: Minoxidil und Finasterid sind die einzigen gut belegten Mittel, Ergebnisse nach 6–12 Monaten.'} : null},
  {id: 'teeth', slot: 'pm', ord: 40, min: 4, area: 'zaehne', n: c => 'Zähne 2 Min. putzen + Zahnseide' + (c.issue('zaehne', 'zahnfleisch') ? ' (sanft am Zahnfleischrand)' : ''),
    when: c => ({why: c.issue('zaehne', 'zahnfleisch') ? 'Zahnfleisch eingeordnet' : 'Basis', prio: 85})},
  {id: 'lip_pm', slot: 'pm', ord: 45, min: 1, area: 'lippen', n: 'Lippenbalsam dick auftragen',
    when: c => c.issue('lippen', 'pflege') ? {why: 'Lippen eingeordnet', prio: 35} : null},
  {id: 'screens', slot: 'pm', ord: 50, min: 0, area: 'augen', n: c => 'Bildschirme aus um ' + AD.addMin(c.p.sleep, -30),
    when: c => ({why: c.issue('augen', 'ringe') ? 'Augenringe eingeordnet' : 'Besserer Schlaf', prio: c.issue('augen', 'ringe') ? 65 : 40})},
  {id: 'sleep', slot: 'pm', ord: 60, min: 0, area: 'augen', n: c => 'Licht aus um ' + c.p.sleep + ' (' + AD.sleepH(c.p.sleep, c.p.wake) + ' h bis ' + c.p.wake + ')',
    when: c => { const h = AD.sleepH(c.p.sleep, c.p.wake); return {why: h < 7 ? 'Nur ' + h + ' h Schlaf geplant – zu wenig' : 'Schlaf ist die Basis für Haut und Augen', prio: 95, d: h < 7 ? 'Unter 7 h sieht man Augenringe, fahle Haut und Schwellungen. Früher ins Bett oder später aufstehen.' : ''}; }},

  /* ---------- Fällig nach Abstand (Tage) ---------- */
  {id: 'trim', slot: 'due', min: 8, area: 'grooming', every: c => ({stoppeln: 3, kurz: 5, voll: 10})[c.p.beard] || 7,
    n: c => c.p.beard === 'stoppeln' ? 'Stoppeln auf Länge trimmen, Hals- und Wangenlinie' : 'Bart trimmen, Halslinie zwei Finger über dem Adamsapfel',
    when: c => !c.f && ['stoppeln', 'kurz', 'voll'].includes(c.p.beard) ? {why: 'Bartlänge ' + c.p.beard, prio: c.issue('grooming', 'konturen') ? 60 : 40} : null},
  {id: 'brows', slot: 'due', min: 5, area: 'grooming', every: () => 14, n: 'Augenbrauen: Zwischenraum und Ausreißer zupfen',
    when: c => ({why: c.issue('grooming', 'brauen') || c.issue('augen', 'brauen') ? 'Brauen eingeordnet' : 'Basis-Pflege', prio: 30})},
  {id: 'nosehair', slot: 'due', min: 2, area: 'grooming', every: () => 14, n: 'Nasen- und Ohrenhaare kürzen',
    when: c => !c.f ? {why: 'Basis-Pflege', prio: c.issue('grooming', 'haare') ? 50 : 25} : null},
  {id: 'pillow', slot: 'due', min: 2, area: 'haut', every: c => c.issue('haut', 'akne') ? 3 : 7, n: 'Kissenbezug wechseln',
    when: c => ({why: c.issue('haut', 'akne') ? 'Akne eingeordnet' : 'Hygiene', prio: c.issue('haut', 'akne') ? 45 : 20})},
  {id: 'keto', slot: 'due', min: 5, area: 'haare', every: () => 3, n: 'Ketoconazol-Shampoo, 3 Min. einwirken lassen',
    when: c => c.issue('haare', 'pflege') || (c.p.loss !== 'nein' && c.p.loss) ? {why: c.issue('haare', 'pflege') ? 'Schuppen/Kopfhaut eingeordnet' : 'Haarausfall: unterstützt die Kopfhaut', prio: 40} : null},
  {id: 'haircut', slot: 'due', min: 45, area: 'haare', every: c => ({kurz: 21, mittel: 35, lang: 70, glatze: 3})[c.p.hair] || 28,
    n: c => c.p.hair === 'glatze' ? 'Kopf rasieren oder trimmen' : 'Haarschnitt (Termin machen)',
    when: c => c.p.hair ? {why: 'Haarlänge ' + c.p.hair, prio: c.issue('haare', 'schnitt') ? 55 : 30} : null},
  {id: 'photo', slot: 'due', min: 3, area: 'ausdruck', every: () => 7, n: 'Fortschrittsfoto: Front und Profil, gleiches Licht und Abstand',
    when: c => ({why: 'Nur so siehst du ehrlich, was sich verändert', prio: 45})},
  {id: 'neck', slot: 'due', min: 10, area: 'profil', every: () => 3, n: 'Nackentraining in Herakles (Vorlage „Adonis · Hals & Haltung“)',
    when: c => c.issue('profil', 'hals') || c.issue('profil', 'winkel') || c.issue('kiefer', 'definition') ? {why: 'Hals/Kieferlinie eingeordnet', prio: 55} : null},
  {id: 'whiten', slot: 'due', min: 2, area: 'zaehne', every: () => 180, n: 'Professionelle Zahnreinigung (Termin)',
    when: c => ({why: c.issue('zaehne', 'farbe') ? 'Zahnfarbe eingeordnet' : 'Alle 6 Monate', prio: c.issue('zaehne', 'farbe') ? 45 : 20})}
];

/* Zeit-Helfer */
AD.toMin = s => { const [h, m] = String(s || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
AD.fromMin = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
AD.addMin = (s, d) => AD.fromMin(AD.toMin(s) + d);
AD.sleepH = (sl, wk) => { let d = AD.toMin(wk) - AD.toMin(sl); if (d <= 0) d += 1440; return Math.round(d / 30) / 2; };

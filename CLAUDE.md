# Trainingsplan-App

Web-App, die Trainingspläne berechnet und Trainings trackt. Ein Nutzer, ein Gerät, offline, kein Backend.
Oberfläche auf Deutsch, Code-Bezeichner auf Englisch.

## Befehle

- `npm run dev`: Entwicklungsserver
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`: nach jeder Phase alle vier ausführen

TypeScript bleibt auf 6.0, weil typescript-eslint Version 7 noch nicht unterstützt.
Der `overrides`-Eintrag für `glob` in `package.json` behebt Sicherheitswarnungen aus `workbox-build`.
Offline-Betrieb nur mit dem Build testen (`npm run build`, dann `npm run preview`), nicht mit `npm run dev`.

Veröffentlicht wird über GitHub Pages: Jeder Push auf `main` geht nach bestandener Prüfung online (`.github/workflows/deploy.yml`). Das Repository ist öffentlich, also nie persönliche Daten oder Sicherungsdateien einchecken.

## Struktur

- `src/engine/`: reiner Rechenkern, importiert nur eigene Dateien und Zod (per ESLint gesichert)
  - `formulas/`: eine Datei pro Formel F1 bis F13 mit Metadaten, Stützpunkte in `repCurves.ts`
  - `modes/`: eine Datei pro Planmodus. Ein Modus legt nur fest, wie Intensität und Volumen über die Wochen verlaufen. `blockMode.ts` macht fertige und eigene Modi gleich ansprechbar, deshalb `modeOfBlock` statt `getPlanMode` für Abschnitte nutzen
  - `plan/`: gemeinsame Berechnung für alle Modi (`generatePlan.ts`), Abschnitte (`course.ts`), Rechenwege (`explain.ts`), Werte für den ganzen Plan (`baseParams.ts`)
  - `sources.ts`: Studienverzeichnis
- `src/data/`: Datensätze (`schema.ts`), Dexie (`db.ts`), Zugriff (`repositories.ts`, Trainings in `trainings.ts`), Sicherung (`backup.ts`), `useLive` für die Oberfläche, Umstellung älterer Daten (`upgrades.ts`)
- `src/features/`, `src/ui/`: Oberfläche, Datenbankzugriff nur über Repositories
  - `features/plan/buildPlan.ts`: macht aus den Eingaben einen berechneten Plan, Abschnitte während der Eingabe in `blockDraft.ts`
  - `features/modes/`: eigene Modi mit Wochentabelle
  - `features/analytics/analyze.ts`: Zahlen der Auswertung, nur beendete Trainings und ohne Aufwärmsätze
- `docs/nuzzo-tabellen.md`: Herkunft der F1-Tabellen und geänderte Prüfwerte

## Regeln

- Ungewöhnliche Ergebnisse markieren, nie blockieren oder heimlich korrigieren.
- Grenzwerte und Raten sind Parameter (`baseParams.ts` oder Planmodus), keine Zahlen im Code.
- Jede Formel nennt Nummer, Quelle und Evidenz-Status. Im Zweifel gilt "annahme".
- Keine Werte oder DOI erfinden. Nur selbst geöffnete Quellen eintragen.
- Intensitäten, Raten und Zuwächse sind intern Anteile (0.75), nur die Stützpunkte stehen in Prozent.
- `loadKg` und ORM sind immer die Systemlast, `externalLoadKg` ist das aufgelegte Gewicht.
- Intern ungerundet rechnen, nur Gewichte und Anzeigen runden.
- Pläne speichern ihre Eingaben je Fassung (`PlanRecord.revisions`). Eine Änderung ergänzt eine Fassung, jedes Training verweist auf seine.
- Ein Trainingstag kann mehrere Wochentage haben. Jeder Termin hat eine eigene Kennung (`planDays.ts`), `dayId` geplanter Trainings deshalb nie direkt mit `PlanDay.id` vergleichen.
- Ein Plan besteht aus Abschnitten (`PlanInput.blocks`), jeder mit Modus und Dauer. 100 % Volumen ist immer das Startvolumen des ganzen Plans, das ORM läuft über alle Abschnitte weiter.
- Eigene Modi (`customModes`) werden in Pläne kopiert (`PlanBlock.custom`). Änderungen am Modus dürfen bestehende Pläne nie verändern.
- Übungen können einen eigenen Verlauf haben (`PlanExerciseInput.blocks`), gleich lang wie der Plan. Abschnitte einer Übung immer über `blocksOf` holen.
- Neue Pläne ändern Werte von Training zu Training (`PlanInput.progression = "training"`), gezählt je Übung in Wochen (F12). Ältere Pläne ohne das Feld rechnen weiter wochenweise und dürfen sich nie ändern (Prüfsumme im Test).
- Jede Übung hat zwei Stände (`ExercisePoint`): `position` (Stelle im Plan) bestimmt Intensität und sinkendes Volumen, `progress` (nur Absolviertes) bestimmt ORM und steigendes Volumen.
- Offene Trainings werden beim Lesen aus dem Verlauf neu berechnet (`src/data/progress.ts`), nie direkt aus `db.plannedSessions` anzeigen. Beim Start oder Überspringen werden die Werte festgeschrieben.
- Freie Tage: `PlanRevision.schedule = "free"`, `date` ist `null` bis zum Start, in `weekdays` zählt nur die Anzahl. Das Zieldatum (`PlanBlock.targetDate`, F13) gibt es nur dort, bei Modi mit `hasTarget`.
- Schwere und leichte Tage (F11): `PlanDay.shifts` je Wochentag, im Rechenkern `PlanDayInput.shift`. Intensität in Prozentpunkten, Volumen im Verhältnis zum Wochenwert. Ohne Abweichung fehlt das Feld.
- Einfaches Tracking ist Standard (`SimpleExercise.tsx`): `rateExercise` erledigt offene Sätze mit den angezeigten Werten und merkt sich, welche (`feedback.completedSetIds`). Die Bewertung ändert keinen Plan. Das Tracking je Satz liegt hinter „Präziseres Tracking“ (`settings.preciseTracking`).
- `drawnIntensity` ist die vorgesehene Intensität vor dem Runden, auch bei Modi ohne Auslosung.
- Neu berechnet werden nur nicht begonnene Trainings ab heute (`mergeSessions.ts`).
- Bei neuen Feldern oder Tabellen immer auch `backupSchema.ts` anpassen, sonst schlägt das Einspielen fehl.
- Veröffentlichte Dexie-Versionen nie ändern, sondern eine neue Version mit Migration ergänzen. Sicherungen nutzen dieselben Schritte aus `upgrades.ts`.
- Seiten liegen hinter dem # der Adresse (`useHashRoute`), dafür gibt es bewusst keine Router-Bibliothek.
- Eine neue App-Version gilt erst, wenn die App ganz geschlossen und neu geöffnet wurde, damit kein Training unterbrochen wird.
- Diagrammfarben (`--series-1`, `--series-2` in `src/index.css`) sind für beide Farbschemata auf Kontrast und Farbfehlsichtigkeit geprüft. Nach Änderungen neu prüfen.
- Ändern sich berechnete Werte, `ENGINE_VERSION` erhöhen.
- Kein `any`, keine Magic Numbers in der Oberfläche. Der Besitzer kennt wenig TypeScript: lesbar schreiben.
- Neue Bibliotheken nur mit kurzer Begründung.
- Nicht bauen: Login, mehrere Nutzer, Server-Sync, App-Stores, ORM-Korrektur aus Trainingsdaten.
- In Phasen arbeiten und nach jeder Phase auf Freigabe warten. Stand: Phase 7 abgeschlossen (schwere und leichte Tage), danach einfaches Tracking, freie Tage, Steigerung von Training zu Training und Zieldatum ergänzt. Geplant: Der Faktor in `f12Progress.ts` soll von der Pause zwischen Trainings abhängen, die Kurve recherchiert der Besitzer. Weitere Phasen sind noch nicht vereinbart.

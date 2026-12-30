# Trainingsplan-App

Web-App, die Trainingspläne berechnet und Trainings trackt. Sie läuft offline, alle Daten bleiben auf dem Gerät. Es gibt keinen Server und kein Tracking.

App öffnen: https://marco230199.github.io/trainingsplan-app/

## Auf dem iPhone installieren

1. Adresse in Safari öffnen.
2. „Teilen“, dann „Zum Home-Bildschirm“ wählen.
3. App über das neue Symbol starten und erst dort Daten eintragen.

Regelmäßig unter „Einstellungen“ eine Sicherung speichern. Wird die App gelöscht, sind auch die Daten weg.

## Entwicklung

Voraussetzung ist Node.js 22.

```sh
npm ci
npm run dev
```

Vor jeder Änderung an `main` müssen `npm run typecheck`, `npm run lint`, `npm test` und `npm run build` bestehen. GitHub prüft das automatisch und veröffentlicht nur einen fehlerfreien Stand.

Aufbau und Regeln stehen in [CLAUDE.md](CLAUDE.md).

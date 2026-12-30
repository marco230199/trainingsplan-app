import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "node_modules"] },
  js.configs.recommended,
  tseslint.configs.strict,
  reactHooks.configs.flat.recommended,
  {
    // Der Rechenkern muss für sich allein laufen. Erlaubt sind nur eigene Dateien und Zod.
    files: ["src/engine/**/*.ts"],
    ignores: ["src/engine/**/*.test.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(?!\\.{1,2}/|zod$).*",
              message: "Der Rechenkern darf außer Zod keine Pakete importieren.",
            },
            {
              regex: "(^|/)(data|features|ui)(/|$)",
              message: "Der Rechenkern darf nichts aus data, features oder ui importieren.",
            },
            {
              regex: "(^|/)(App|main)(\\.tsx?)?$",
              message: "Der Rechenkern darf nichts aus der Oberfläche importieren.",
            },
          ],
        },
      ],
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random", message: "Nutze den Generator aus rng.ts." },
      ],
      "no-restricted-globals": [
        "error",
        { name: "Date", message: "Der Rechenkern kennt keine Uhrzeit. Übergib Wochen als Zahl." },
        { name: "crypto", message: "Nutze den Generator aus rng.ts." },
        { name: "window", message: "Kein Browserzugriff im Rechenkern." },
        { name: "document", message: "Kein Browserzugriff im Rechenkern." },
        { name: "indexedDB", message: "Kein Datenbankzugriff im Rechenkern." },
      ],
    },
  },
  {
    // Die Oberfläche greift nur über Repositories auf die Datenbank zu.
    files: ["src/features/**/*.{ts,tsx}", "src/ui/**/*.{ts,tsx}", "src/*.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ regex: "^dexie", message: "Zugriff auf Dexie nur in src/data." }] },
      ],
    },
  },
);

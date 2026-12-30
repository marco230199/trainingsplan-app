import { repositories } from "../../data/repositories";
import { useLive } from "../../data/useLive";
import { Loading, PageTitle } from "../../ui/layout";

export function CustomModesPage() {
  const modes = useLive(repositories.customModes.list);
  if (!modes) return <Loading />;
  return (
    <>
      <PageTitle back={{ href: "#/mehr", label: "Mehr" }}>Eigene Modi</PageTitle>
      <p className="mb-5">
        Hier legst du Woche für Woche fest, wie schwer und wie umfangreich du trainierst. Beim
        Erstellen eines Plans wählst du den Modus dann unter „Verlauf“ aus.
      </p>
      {modes.length > 0 && (
        <ul className="mb-5 divide-y divide-line rounded-xl border border-line bg-surface">
          {modes.map((mode) => (
            <li key={mode.id}>
              <a href={`#/modi/${mode.id}`} className="block px-4 py-3">
                <span className="font-semibold">{mode.name}</span>
                <span className="block text-sm text-muted">
                  {mode.weeks.length} {mode.weeks.length === 1 ? "Woche" : "Wochen"}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <a
        href="#/modi/neu"
        className="flex min-h-11 items-center justify-center rounded-lg bg-accent font-semibold text-on-accent"
      >
        Modus erstellen
      </a>
    </>
  );
}

import { PageTitle } from "../../ui/layout";

const LINKS = [
  { href: "#/modi", label: "Eigene Modi", text: "Verläufe, die du selbst Woche für Woche festlegst" },
  { href: "#/formeln", label: "Formeln und Quellen", text: "Wie gerechnet wird und worauf es beruht" },
  { href: "#/einstellungen", label: "Einstellungen", text: "Datensicherung und alle Parameter" },
] as const;

export function MorePage() {
  return (
    <>
      <PageTitle>Mehr</PageTitle>
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
        {LINKS.map(({ href, label, text }) => (
          <li key={href}>
            <a href={href} className="block px-4 py-3">
              <span className="font-semibold">{label}</span>
              <span className="block text-sm text-muted">{text}</span>
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}

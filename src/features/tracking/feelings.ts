import type { Feeling } from "../../data/schema";

interface FeelingOption {
  id: Feeling;
  label: string;
  /** Hintergrund als Tailwind-Klasse. */
  fill: string;
  border: string;
}

/** Von leicht nach schwer. Farben stehen nie allein, der Text gehört immer dazu. */
export const FEELINGS: readonly FeelingOption[] = [
  { id: "easy", label: "Einfach", fill: "bg-feeling-easy", border: "border-feeling-easy" },
  { id: "right", label: "Genau richtig", fill: "bg-feeling-right", border: "border-feeling-right" },
  { id: "hard", label: "Zu schwer", fill: "bg-feeling-hard", border: "border-feeling-hard" },
];

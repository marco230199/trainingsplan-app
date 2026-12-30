/**
 * Liest eine deutsche Zahleneingabe. null = leer oder keine Zahl.
 * Komma und Punkt gelten als Dezimalzeichen, weil manche Handytastaturen nur den Punkt anbieten.
 * Ausnahme: Drei Ziffern nach dem Punkt sind Tausender, "2.025" ist also 2025.
 */
export function parseNumber(text: string): number | null {
  // Handytastaturen setzen statt "-" manchmal ein typografisches Minus oder einen Gedankenstrich.
  const trimmed = text.trim().replace(/^[−–]/, "-").replace(/^\+/, "");
  if (/^-?[1-9]\d{0,2}(\.\d{3})+(,\d*)?$/.test(trimmed)) {
    return Number(trimmed.replaceAll(".", "").replace(",", "."));
  }
  if (!/^-?(\d+([.,]\d*)?|[.,]\d+)$/.test(trimmed)) return null;
  return Number(trimmed.replace(",", "."));
}

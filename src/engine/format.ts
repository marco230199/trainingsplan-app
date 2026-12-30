/** Zahlen für die Anzeige, deutsche Schreibweise. Gerechnet wird immer ungerundet. */
export function formatNumber(value: number, maxDecimals = 2): string {
  return value.toLocaleString("de-DE", { maximumFractionDigits: maxDecimals });
}

export function formatKg(value: number, maxDecimals = 2): string {
  return `${formatNumber(value, maxDecimals)} kg`;
}

/** Anteil als Prozent: 0,75 wird 75 %. */
export function formatPercent(share: number, maxDecimals = 1): string {
  return `${formatNumber(share * 100, maxDecimals)} %`;
}

/** Abweichung in Prozent mit Vorzeichen und ohne Prozentzeichen: 0,05 wird +5. */
export function formatSigned(share: number, maxDecimals = 1): string {
  const percent = share * 100;
  return `${percent < 0 ? "−" : "+"}${formatNumber(Math.abs(percent), maxDecimals)}`;
}

// Spanish (Paraguay) number words for receipts: 150000 -> "ciento cincuenta mil".

const UNITS = ["", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez",
  "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte",
  "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const TENS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const HUNDREDS = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];

function below1000(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "cien";
  const h = Math.floor(n / 100);
  const rest = n % 100;
  let restWords = "";
  if (rest < 30) restWords = UNITS[rest];
  else restWords = TENS[Math.floor(rest / 10)] + (rest % 10 ? ` y ${UNITS[rest % 10]}` : "");
  return [HUNDREDS[h], restWords].filter(Boolean).join(" ");
}

/** "uno" becomes "un"/"veintiún" before "mil"/"millones". */
function apocope(words: string): string {
  return words.replace(/veintiuno$/, "veintiún").replace(/uno$/, "un");
}

function integerToWords(n: number): string {
  if (n === 0) return "cero";
  const parts: string[] = [];
  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor((n % 1_000_000) / 1000);
  const units = n % 1000;
  if (millions) {
    parts.push(millions === 1 ? "un millón" : `${apocope(integerToWords(millions))} millones`);
  }
  if (thousands) parts.push(thousands === 1 ? "mil" : `${apocope(below1000(thousands))} mil`);
  if (units) parts.push(below1000(units));
  return parts.join(" ");
}

/** Amount in words; decimals (dollars) as "con NN/100". */
export function numberToSpanishWords(amount: number): string {
  const integer = Math.floor(Math.abs(amount));
  const cents = Math.round((Math.abs(amount) - integer) * 100);
  const words = integerToWords(integer);
  return cents ? `${words} con ${String(cents).padStart(2, "0")}/100` : words;
}

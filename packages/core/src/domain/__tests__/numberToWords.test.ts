import { describe, it, expect } from "vitest";
import { numberToSpanishWords } from "../services/numberToWords";

describe("numberToSpanishWords", () => {
  it.each([
    [0, "cero"], [1, "uno"], [15, "quince"], [21, "veintiuno"], [30, "treinta"], [45, "cuarenta y cinco"],
    [100, "cien"], [101, "ciento uno"], [999, "novecientos noventa y nueve"],
    [1000, "mil"], [1001, "mil uno"], [21000, "veintiún mil"], [31000, "treinta y un mil"],
    [150000, "ciento cincuenta mil"], [100000, "cien mil"], [1_000_000, "un millón"],
    [2_500_000, "dos millones quinientos mil"], [21_000_000, "veintiún millones"],
    [1_234_567, "un millón doscientos treinta y cuatro mil quinientos sesenta y siete"],
  ])("%i -> %s", (n, words) => {
    expect(numberToSpanishWords(n)).toBe(words);
  });

  it("writes cents for dollar amounts", () => {
    expect(numberToSpanishWords(120.5)).toBe("ciento veinte con 50/100");
  });
});

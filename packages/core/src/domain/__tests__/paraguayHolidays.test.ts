import { describe, it, expect } from "vitest";
import { getParaguayHolidays, easterSunday } from "../services/paraguayHolidays";
import { toDateKey, fromDateKey, eachDateKey } from "../services/dateKey";

describe("getParaguayHolidays", () => {
  it("returns the 2026 national holidays with decree moves and extras", () => {
    const list = getParaguayHolidays(2026).map((h) => `${h.dateKey} ${h.id}`);
    expect(list).toEqual([
      "2026-01-01 NEW_YEAR",
      "2026-03-02 HEROES",
      "2026-04-02 HOLY_THURSDAY",
      "2026-04-03 GOOD_FRIDAY",
      "2026-05-01 LABOUR",
      "2026-05-14 INDEPENDENCE_14",
      "2026-05-15 INDEPENDENCE_15",
      "2026-06-12 CHACO_PEACE",
      "2026-06-22 CONSTITUTION",
      "2026-06-30 DECREE_EXTRA",
      "2026-08-15 ASUNCION",
      "2026-09-28 BOQUERON",
      "2026-12-08 CAACUPE",
      "2026-12-25 CHRISTMAS",
    ]);
  });

  it("keeps the law date of a moved holiday", () => {
    const heroes = getParaguayHolidays(2026).find((h) => h.id === "HEROES");
    expect(heroes?.originalDateKey).toBe("2026-03-01");
  });

  it("uses law dates for a year without known decrees", () => {
    // Far enough ahead that no decree will have been added for it.
    const keys = getParaguayHolidays(2099).map((h) => h.dateKey);
    expect(keys).toContain("2099-03-01");
    expect(keys).toContain("2099-06-20");
    expect(keys).toContain("2099-09-29");
  });

  it("includes both independence days and no Carnival", () => {
    const keys = getParaguayHolidays(2025).map((h) => h.dateKey);
    expect(keys).toContain("2025-05-14");
    expect(keys).toContain("2025-05-15");
    // Carnival 2025 was Mon 3 / Tue 4 March; it is not a national holiday in Paraguay.
    expect(keys).not.toContain("2025-03-03");
    expect(keys).not.toContain("2025-03-04");
    expect(keys).not.toContain("2025-02-01");
  });

  it("computes Holy Week from Easter", () => {
    expect(toDateKey(easterSunday(2025))).toBe("2025-04-20");
    const keys = getParaguayHolidays(2025).map((h) => h.dateKey);
    expect(keys).toContain("2025-04-17");
    expect(keys).toContain("2025-04-18");
  });
});

describe("dateKey helpers", () => {
  it("round-trips and rejects invalid dates", () => {
    expect(toDateKey(fromDateKey("2026-02-28")!)).toBe("2026-02-28");
    expect(fromDateKey("2026-02-30")).toBeNull();
    expect(fromDateKey("30/01/2026")).toBeNull();
  });

  it("lists days inclusively across months", () => {
    expect(eachDateKey("2026-01-30", "2026-02-02")).toEqual(["2026-01-30", "2026-01-31", "2026-02-01", "2026-02-02"]);
    expect(eachDateKey("2026-02-02", "2026-01-30")).toEqual([]);
  });
});

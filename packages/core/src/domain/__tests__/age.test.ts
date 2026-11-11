import { describe, it, expect } from "vitest";
import { ageOn, nextBirthday, birthdayInYear, ageCategoryFor } from "../services/age";
import { toDateKey } from "../services/dateKey";
import { PatientAgeCategory } from "../value-objects/PatientAgeCategory";

describe("ageOn", () => {
  it("counts whole years and turns on the birthday", () => {
    expect(ageOn("1990-11-12", new Date(2026, 10, 11))).toBe(35);
    expect(ageOn("1990-11-12", new Date(2026, 10, 12, 0, 5))).toBe(36);
  });
  it("returns null for invalid or future dates", () => {
    expect(ageOn("1990-02-30", new Date(2026, 0, 1))).toBeNull();
    expect(ageOn("2030-01-01", new Date(2026, 0, 1))).toBeNull();
  });
  it("handles Feb 29 birthdays in non-leap years", () => {
    expect(toDateKey(birthdayInYear("2008-02-29", 2026)!)).toBe("2026-02-28");
    expect(ageOn("2008-02-29", new Date(2026, 1, 27))).toBe(17);
    expect(ageOn("2008-02-29", new Date(2026, 1, 28))).toBe(18);
  });
});

describe("nextBirthday", () => {
  it("is today when the birthday is today, otherwise this or next year", () => {
    const today = new Date(2026, 10, 11, 15, 0);
    expect(toDateKey(nextBirthday("1990-11-11", today)!)).toBe("2026-11-11");
    expect(toDateKey(nextBirthday("1990-12-01", today)!)).toBe("2026-12-01");
    expect(toDateKey(nextBirthday("1990-01-05", today)!)).toBe("2027-01-05");
  });
});

describe("ageCategoryFor", () => {
  it("is MINOR under 18", () => {
    expect(ageCategoryFor(17)).toBe(PatientAgeCategory.MINOR);
    expect(ageCategoryFor(18)).toBe(PatientAgeCategory.ADULT);
  });
});

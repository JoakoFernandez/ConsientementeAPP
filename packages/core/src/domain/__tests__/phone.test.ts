import { describe, it, expect } from "vitest";
import { toWhatsAppNumber } from "../services/phone";

describe("toWhatsAppNumber", () => {
  it("normalises Paraguayan mobiles written locally", () => {
    expect(toWhatsAppNumber("0981 123 456")).toBe("595981123456");
    expect(toWhatsAppNumber("0981-123-456")).toBe("595981123456");
    expect(toWhatsAppNumber("981123456")).toBe("595981123456");
  });
  it("accepts numbers already in international format", () => {
    expect(toWhatsAppNumber("+595 981 123456")).toBe("595981123456");
    expect(toWhatsAppNumber("595981123456")).toBe("595981123456");
    expect(toWhatsAppNumber("0054 9 11 1234 5678")).toBe("5491112345678");
    expect(toWhatsAppNumber("+39 333 1234567")).toBe("393331234567");
  });
  it("accepts Asunción landlines", () => {
    expect(toWhatsAppNumber("021 123 456")).toBe("59521123456");
  });
  it("rejects empty or implausible numbers", () => {
    expect(toWhatsAppNumber("")).toBeNull();
    expect(toWhatsAppNumber("123")).toBeNull();
    expect(toWhatsAppNumber("0981 123 456 789 0")).toBeNull();
  });
});

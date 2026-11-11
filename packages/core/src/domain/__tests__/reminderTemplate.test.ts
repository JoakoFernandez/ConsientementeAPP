import { describe, it, expect } from "vitest";
import { renderReminderTemplate } from "../services/reminderTemplate";

const values = { nombre: "Ana", fecha: "12 de noviembre", hora: "15:00", profesional: "Lic. Paz", enlace: "" };

describe("renderReminderTemplate", () => {
  it("fills Spanish placeholders and English aliases", () => {
    expect(renderReminderTemplate("Hola {nombre}, {fecha} {hora} con {profesional}.", values)).toBe("Hola Ana, 12 de noviembre 15:00 con Lic. Paz.");
    expect(renderReminderTemplate("Hi {Name} at {time}", values)).toBe("Hi Ana at 15:00");
  });
  it("does not double the period after a time like 09:00 a. m.", () => {
    expect(renderReminderTemplate("A las {hora}. Saludos...", { ...values, hora: "09:00 a. m." })).toBe("A las 09:00 a. m. Saludos...");
  });

  it("drops an empty link cleanly and keeps unknown placeholders", () => {
    expect(renderReminderTemplate("Sesión a las {hora} {enlace}. ¿Confirmás? {otro}", values)).toBe("Sesión a las 15:00. ¿Confirmás? {otro}");
    expect(renderReminderTemplate("Link: {enlace}", { ...values, enlace: "https://meet.example/x" })).toBe("Link: https://meet.example/x");
  });
});

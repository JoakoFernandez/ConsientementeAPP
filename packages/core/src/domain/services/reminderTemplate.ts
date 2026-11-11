// WhatsApp reminder text from a template the professional can edit.
// Placeholders: {nombre} {fecha} {hora} {profesional} {enlace} (English aliases {name} {date}
// {time} {professional} {link} also work). Unknown placeholders are left as typed.

export interface ReminderValues {
  nombre: string;
  fecha: string;
  hora: string;
  profesional: string;
  /** Video-call link; empty for in-person sessions. */
  enlace: string;
}

const ALIASES: Record<string, keyof ReminderValues> = {
  nombre: "nombre", name: "nombre",
  fecha: "fecha", date: "fecha",
  hora: "hora", time: "hora",
  profesional: "profesional", professional: "profesional",
  enlace: "enlace", link: "enlace",
};

export function renderReminderTemplate(template: string, values: ReminderValues): string {
  return template
    .replace(/\{(\w+)\}/g, (match, key: string) => {
      const field = ALIASES[key.toLowerCase()];
      return field ? values[field] : match;
    })
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +([.,;!?])/g, "$1")
    // "a las 09:00 a. m." followed by the template's own period: keep one (but not an ellipsis).
    .replace(/(?<!\.)\.\.(?!\.)/g, ".")
    .trim();
}

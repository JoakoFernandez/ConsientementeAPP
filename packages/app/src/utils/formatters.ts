import { useSettingsStore } from "../stores/settingsStore";
import { t } from "../i18n";
import { colors } from "../theme";

export function currencySymbol(): string {
  return useSettingsStore.getState().currency === "USD" ? "$" : "Gs.";
}

export function formatCurrency(amount: number): string {
  return `${currencySymbol()} ${amount.toLocaleString("es-AR")}`;
}

// Parses user-typed amounts like "150.000" (Gs.) or "1,250.50" ($). Returns NaN if invalid.
export function parseAmount(text: string): number {
  const s = text.trim().replace(/\s/g, "");
  if (!/^\d[\d.,]*$/.test(s)) return NaN;
  if (useSettingsStore.getState().currency !== "USD") {
    // Guaraníes have no decimals: every "." or "," is a thousands separator.
    return Number(s.replace(/[.,]/g, ""));
  }
  // Dollars: the last separator is decimal only if followed by 1–2 digits.
  const lastSep = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
  const decimals = lastSep >= 0 ? s.length - lastSep - 1 : 0;
  if (lastSep < 0 || decimals === 0 || decimals > 2) return Number(s.replace(/[.,]/g, ""));
  return Number(`${s.slice(0, lastSep).replace(/[.,]/g, "")}.${s.slice(lastSep + 1)}`);
}

export function getFrequencyLabel(frequency: string): string {
  const labels: Record<string, string> = {
    PER_SESSION: "Por Sesión / Per Session",
    WEEKLY: "Semanal / Weekly",
    MONTHLY: "Mensual / Monthly",
  };
  return labels[frequency] || frequency;
}

export function getWeekDayLabel(weekDay: string): string {
  const labels: Record<string, string> = {
    MONDAY: t("weekday.monday"),
    TUESDAY: t("weekday.tuesday"),
    WEDNESDAY: t("weekday.wednesday"),
    THURSDAY: t("weekday.thursday"),
    FRIDAY: t("weekday.friday"),
    SATURDAY: t("weekday.saturday"),
    SUNDAY: t("weekday.sunday"),
  };
  return labels[weekDay] || weekDay;
}

export function getStatusColor(status: string): string {
  const palette: Record<string, string> = {
    PAID: colors.success,
    PENDING: colors.warning,
    OVERDUE: colors.danger,
    COMPLETED: colors.success,
    NO_SHOW: colors.danger,
    SCHEDULED: colors.info,
    CANCELLED: colors.textMuted,
    WAITING_CONFIRMATION: colors.warning,
    CONFIRMED: colors.success,
  };
  return palette[status] || colors.textMuted;
}

export function getStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    PAID: t("payment.paid"),
    PENDING: t("payment.pending"),
    OVERDUE: t("payment.overdue"),
    SCHEDULED: t("session.scheduled"),
    COMPLETED: t("session.completed"),
    NO_SHOW: t("session.noShow"),
    CANCELLED: t("session.cancelled"),
    WAITING_CONFIRMATION: t("session.waitingConfirmation"),
    CONFIRMED: t("session.confirmed"),
  };
  return labels[status] || status;
}

export function getInvoiceColor(invoiceStatus: string): string {
  return invoiceStatus === "ISSUED" ? colors.success : colors.warning;
}

export function getInvoiceLabel(invoiceStatus: string): string {
  return invoiceStatus === "ISSUED" ? t("payment.invoiceIssued") : t("payment.invoicePending");
}

export function getPaymentMethodLabel(method: string | null | undefined): string {
  return method ? t(`payment.method${method}`) : "";
}

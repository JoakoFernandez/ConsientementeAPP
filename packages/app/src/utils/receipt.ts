import { ClinicProfile, Patient, Payment, numberToSpanishWords, NO_SHOW_CHARGE_NOTE } from "@consientemente/core";
import { t } from "../i18n";
import { useSettingsStore } from "../stores/settingsStore";
import { formatDate } from "./date";
import { formatCurrency, getFrequencyLabel, getPaymentMethodLabel } from "./formatters";
import { showAlert } from "./alert";

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Printable receipt (internal, not a tax invoice). All user data is HTML-escaped. */
export function receiptHtml(payment: Payment, patient: Patient | null, profile: ClinicProfile | null): string {
  const e = (s: string | null | undefined) => escapeHtml(s ?? "");
  const currencyWord = useSettingsStore.getState().currency === "USD" ? t("receipt.dollars") : t("receipt.guaranies");
  const concept = payment.sessionId
    ? t(payment.notes === NO_SHOW_CHARGE_NOTE ? "receipt.conceptNoShow" : "receipt.conceptSession", { date: formatDate(new Date(payment.date)) })
    : t("receipt.conceptGeneric", { frequency: getFrequencyLabel(payment.frequency) });
  const number = String(payment.receiptNumber ?? 0).padStart(6, "0");
  const header = [profile?.psychologistName, profile?.ruc && `RUC ${profile.ruc}`, profile?.address, profile?.phone]
    .filter(Boolean)
    .map((x) => e(x as string))
    .join(" · ");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${e(t("receipt.title"))} ${number}</title>
<style>
  body { font-family: Georgia, serif; color: #3E362E; max-width: 720px; margin: 40px auto; padding: 0 24px; }
  .box { border: 2px solid #B4704A; border-radius: 12px; padding: 28px 32px; }
  .top { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1px solid #E8DFD3; padding-bottom: 12px; }
  h1 { margin: 0; font-size: 24px; color: #8F5333; } .num { font-size: 18px; font-weight: bold; }
  .clinic { font-size: 18px; font-weight: bold; margin-top: 12px; } .muted { color: #8C7F70; font-size: 13px; }
  p.line { font-size: 16px; line-height: 1.9; margin: 18px 0; } .amount { font-size: 22px; font-weight: bold; }
  .sign { margin-top: 56px; display: flex; justify-content: flex-end; } .sign div { border-top: 1px solid #3E362E; padding-top: 4px; width: 260px; text-align: center; font-size: 13px; }
  .foot { margin-top: 24px; font-size: 12px; color: #8C7F70; text-align: center; }
  @media print { body { margin: 0 auto; } }
</style></head><body><div class="box">
  <div class="top"><h1>${e(t("receipt.title"))}</h1><span class="num">${e(t("receipt.number"))} ${number}</span></div>
  <div class="clinic">${e(profile?.clinicName)}</div><div class="muted">${header}</div>
  <p class="line">${e(t("receipt.received"))} <b>${e(patient?.name ?? "")}</b>${patient?.dni ? ` (${e(t("receipt.dni"))} ${e(patient.dni)})` : ""}
  ${e(t("receipt.amountOf"))} <b>${e(numberToSpanishWords(payment.amount))} ${e(currencyWord)}</b>
  ${e(t("receipt.concept"))} ${e(concept)}.</p>
  <div class="amount">${e(formatCurrency(payment.amount))}</div>
  <div class="muted">${e(t("payment.method"))}: ${e(getPaymentMethodLabel(payment.method))} · ${e(t("receipt.date"))}: ${e(formatDate(new Date(payment.paidAt ?? payment.date)))}</div>
  <div class="sign"><div>${e(t("receipt.signature"))}</div></div>
  <div class="foot">${e(t("receipt.notFiscal"))}</div>
</div><script>window.onload = () => window.print();</script></body></html>`;
}

export function openReceipt(payment: Payment, patient: Patient | null, profile: ClinicProfile | null): void {
  const w = window.open("", "_blank");
  if (!w) return showAlert(t("payment.receipt"), t("receipt.popupBlocked"));
  w.document.write(receiptHtml(payment, patient, profile));
  w.document.close();
}

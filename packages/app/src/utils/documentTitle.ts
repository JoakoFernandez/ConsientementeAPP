import { Platform } from "react-native";

const APP_NAME = "Consientemente";

/** Sets the browser tab title on web ("Ana Gómez – Consientemente"); no-op on native. */
export function setDocumentTitle(title?: string | null): void {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  document.title = title ? `${title} – ${APP_NAME}` : APP_NAME;
}

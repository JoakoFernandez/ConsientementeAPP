import { Alert, Platform } from "react-native";
import { openDialog } from "../components/ui/Dialog";
import { t } from "../i18n";

// On web the browser's alert/confirm drop the title and the button labels, so an in-app dialog
// is used instead. Native keeps the system alert.

export function showAlert(title: string, message?: string): void {
  if (Platform.OS === "web") {
    openDialog({ title, message, okLabel: "OK" });
    return;
  }
  Alert.alert(title, message);
}

/** Resolves true on OK, false on cancel. `destructive` paints the OK button as a danger action. */
export function askConfirm(
  title: string,
  message: string,
  okLabel = t("common.confirm"),
  cancelLabel = t("common.cancel"),
  destructive = false
): Promise<boolean> {
  if (Platform.OS === "web") return openDialog({ title, message, okLabel, cancelLabel, destructive });
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: cancelLabel, style: "cancel", onPress: () => resolve(false) },
      { text: okLabel, style: destructive ? "destructive" : "default", onPress: () => resolve(true) },
    ]);
  });
}

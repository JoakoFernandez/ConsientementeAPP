import React from "react";
import { Feather } from "@expo/vector-icons";
import { colors } from "../../theme";

export type IconName = React.ComponentProps<typeof Feather>["name"];

/** Line icons (Feather), one stroke weight across the app. */
export function Icon({ name, size = 18, color = colors.textSecondary }: { name: IconName; size?: number; color?: string }) {
  return <Feather name={name} size={size} color={color} />;
}

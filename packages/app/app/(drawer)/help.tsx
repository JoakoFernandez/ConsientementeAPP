import React, { useState } from "react";
import { View, Text, Pressable, StyleSheet, ScrollView } from "react-native";
import { t } from "../../src/i18n";
import { colors, radius, type } from "../../src/theme";
import { Icon } from "../../src/components/ui/Icon";

interface FaqItem {
  q: string;
  a: string;
}

const faqIds = ["1", "2", "3", "4", "5", "9", "6", "7", "8"] as const;

export default function Help() {
  // Built on render so it follows the current language.
  const faqs: FaqItem[] = faqIds.map((n) => ({
    q: t(`help.faq${n}q`),
    a: t(`help.faq${n}a`),
  }));
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View>
        <Text style={styles.title}>{t("help.title")}</Text>
        <Text style={styles.subtitle}>{t("help.subtitle")}</Text>
      </View>

      <View style={styles.list}>
        {faqs.map((item, index) => {
          const open = openIndex === index;
          return (
            <View key={index} style={index > 0 && styles.divider}>
              <Pressable
                style={({ hovered }: any) => [styles.questionRow, hovered && styles.hover]}
                onPress={() => setOpenIndex(open ? null : index)}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
              >
                <Text style={styles.question}>{item.q}</Text>
                <Icon name={open ? "chevron-up" : "chevron-down"} size={18} color={colors.textMuted} />
              </Pressable>
              {open && <Text style={styles.answer}>{item.a}</Text>}
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 24, paddingBottom: 40, gap: 20, maxWidth: 760, width: "100%", alignSelf: "center" },
  title: { ...type.display, color: colors.text },
  subtitle: { fontSize: 14, color: colors.textSecondary, marginTop: 6, lineHeight: 20 },
  list: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: "hidden" },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  questionRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  hover: { backgroundColor: colors.surfaceMuted },
  question: { fontSize: 15, fontWeight: "500", color: colors.text, flex: 1 },
  answer: { fontSize: 14, color: colors.textSecondary, lineHeight: 21, paddingHorizontal: 16, paddingBottom: 16 },
});

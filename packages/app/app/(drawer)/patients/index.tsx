import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, TextInput, FlatList, StyleSheet } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { usePatientStore } from "../../../src/stores/patientStore";
import { PatientCard } from "../../../src/components/PatientCard";
import { t } from "../../../src/i18n";
import { colors, radius } from "../../../src/theme";
import { Button } from "../../../src/components/ui/Button";
import { Icon } from "../../../src/components/ui/Icon";
import { inputStyle } from "../../../src/components/ui/Field";
import { Spinner } from "../../../src/components/ui/Spinner";

export default function PatientsList() {
  const router = useRouter();
  const { patients, loading, search } = usePatientStore();
  const [searchQuery, setSearchQuery] = useState("");
  const query = useRef(searchQuery);
  query.current = searchQuery;

  // The patient list is shared with other screens (which reload it unfiltered): re-apply the
  // current search every time this screen is shown.
  useFocusEffect(
    useCallback(() => {
      search(query.current);
    }, [])
  );

  useEffect(() => {
    const timer = setTimeout(() => search(searchQuery), 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const searching = searchQuery.trim() !== "";

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <View style={styles.header}>
          <View style={styles.searchWrap}>
            <Icon name="search" size={16} color={colors.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder={t("patient.searchPlaceholder")}
              placeholderTextColor={colors.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              accessibilityLabel={t("common.search")}
            />
            {searching && <Button size="sm" variant="ghost" icon="x" label={t("common.clear")} onPress={() => setSearchQuery("")} />}
          </View>
          <Button icon="user-plus" label={t("patient.new")} onPress={() => router.push("/(drawer)/patients/new")} testID="new-patient" />
        </View>

        {loading && patients.length === 0 ? (
          <View style={styles.empty}><Spinner size="large" /></View>
        ) : patients.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{searching ? t("patient.noResults") : t("patient.noPatients")}</Text>
            {!searching && <Text style={styles.emptyText}>{t("patient.noPatientsHint")}</Text>}
          </View>
        ) : (
          <FlatList
            style={styles.list}
            data={patients}
            keyExtractor={(p) => p.id}
            renderItem={({ item, index }) => <PatientCard patient={item} first={index === 0} onPress={(p) => router.push(`/(drawer)/patients/${p.id}`)} />}
            ListFooterComponent={<Text style={styles.count}>{t("patient.count", { count: patients.length })}</Text>}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { flex: 1, padding: 24, gap: 16, maxWidth: 880, width: "100%", alignSelf: "center" },
  header: { flexDirection: "row", gap: 10, alignItems: "center", flexWrap: "wrap" },
  searchWrap: { ...inputStyle, flex: 1, minWidth: 220, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 0, backgroundColor: colors.surface },
  searchInput: { flex: 1, paddingVertical: 9, fontSize: 15, color: colors.text, outlineStyle: "none" } as any,
  list: { flexGrow: 0, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  count: { fontSize: 12, color: colors.textMuted, padding: 12, textAlign: "center", borderTopWidth: 1, borderTopColor: colors.border },
  empty: { paddingVertical: 48, alignItems: "center", gap: 6 },
  emptyTitle: { fontSize: 15, color: colors.text },
  emptyText: { fontSize: 14, color: colors.textSecondary },
});

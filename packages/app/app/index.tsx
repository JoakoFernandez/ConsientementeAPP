import React, { useEffect } from "react";
import { Redirect } from "expo-router";
import { useClinicStore } from "../src/stores/clinicStore";
import { LoadingScreen } from "../src/components/ui/Spinner";

export default function Index() {
  const { profile, loading, load } = useClinicStore();

  useEffect(() => {
    load().catch((e) => console.error("could not load the practice profile:", e));
  }, []);

  if (loading) return <LoadingScreen />;
  if (!profile) return <Redirect href="/setup" />;
  return <Redirect href="/(drawer)/dashboard" />;
}

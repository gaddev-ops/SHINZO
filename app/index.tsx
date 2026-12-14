import { Redirect } from "expo-router";

import { useData } from "@/src/data/store";

export default function Index() {
  const { setting } = useData();
  return <Redirect href={setting("onboarded") === "1" ? "/(tabs)" : "/onboarding"} />;
}

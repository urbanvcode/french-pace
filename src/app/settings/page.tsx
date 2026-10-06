import { providerStatus } from "@/lib/ai/client";
import SettingsTabsView from "@/components/settings/SettingsTabsView";

export const dynamic = "force-dynamic";

export default function Settings() {
  const status = providerStatus();
  return <SettingsTabsView initialStatus={status} defaultTab="appearance" />;
}

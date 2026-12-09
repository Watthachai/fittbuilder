import SettingsShell from "@/components/settings/SettingsShell";
import SystemPage from "@/components/systems/SystemPage";

export const metadata = { title: "ระบบของลูกค้า" };

/** One customer's system: its modules, their codes and where each stands (linked systems). */
export default async function Page(props: PageProps<"/system/[id]">) {
  const { id } = await props.params;
  return (
    <SettingsShell>
      <SystemPage id={id} />
    </SettingsShell>
  );
}

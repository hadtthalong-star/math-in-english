import { ZoneNav } from "@/components/teach/zone-nav";
import { getT } from "@/lib/i18n";
import { MODULES, PERSONAL } from "@/lib/teach/modules";

export default async function ZoneLayout({ children }: { children: React.ReactNode }) {
  const { t } = await getT();
  return (
    <>
      <ZoneNav label="Teacher Zone" links={[...MODULES.map(([href, label]) => ({ href, label })), ...PERSONAL.map(([href, vi, en]) => ({ href, label: t(vi, en) }))]} />
      {children}
    </>
  );
}

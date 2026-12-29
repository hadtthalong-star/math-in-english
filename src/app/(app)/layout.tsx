import { Header } from "@/components/header";
import { requireUser } from "@/lib/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header profile={await requireUser()} />
      {children}
    </>
  );
}

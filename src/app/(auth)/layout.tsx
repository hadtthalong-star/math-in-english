import { Header } from "@/components/header";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header profile={null} />
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-10">
        <div className="card">{children}</div>
      </main>
    </>
  );
}

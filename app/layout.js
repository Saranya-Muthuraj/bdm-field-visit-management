import "./globals.css";
import AppSidebar from "@/components/AppSidebar";
import { resolveActiveBdm } from "@/lib/activeBdm.mjs";

export const metadata = {
  title: "BDM Field Visit Management | Microsystems",
  description:
    "BDM Enterprise Blue field visit planning, outlet intelligence, GPS-assisted check-in, and management oversight workspace.",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }) {
  let bdms = [];
  let activeBdmCode = "BDM001";

  try {
    const resolved = await resolveActiveBdm();
    bdms = resolved.bdms;
    activeBdmCode = resolved.activeBdm.bdmCode;
  } catch {
    // Fallback safely if layout renders during static analysis
  }

  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-[#EDF2F7] text-[#203449]">
        <div className="min-h-screen flex flex-col md:flex-row">
          <AppSidebar bdms={bdms} initialBdmCode={activeBdmCode} />
          <main className="flex-1 min-w-0 px-3.5 sm:px-6 lg:px-8 py-5 pb-12">
            <div className="max-w-5xl mx-auto">{children}</div>
          </main>
        </div>
      </body>
    </html>
  );
}

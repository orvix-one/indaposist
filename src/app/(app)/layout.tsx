import type { ReactNode } from "react";
import { CatalogsProvider } from "@/modules/catalogs";
import { IntakeProvider, SuppliersProvider } from "@/modules/intake";
import { PaymentsProvider } from "@/modules/purchasing";
import { SalesProvider } from "@/modules/sales";
import { PersistenceGate } from "@/shared/persistence/gate";
import { AppShell, Topbar } from "@/shared/ui";
import { AppSidebar } from "./app-sidebar";
import { TestModeButton } from "./test-mode";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <PersistenceGate>
      <CatalogsProvider>
        <SuppliersProvider>
          <IntakeProvider>
            <PaymentsProvider>
              <SalesProvider>
                <AppShell sidebar={<AppSidebar />} topbar={<Topbar start={<TestModeButton />} />}>
                  {children}
                </AppShell>
              </SalesProvider>
            </PaymentsProvider>
          </IntakeProvider>
        </SuppliersProvider>
      </CatalogsProvider>
    </PersistenceGate>
  );
}

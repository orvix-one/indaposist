import type { Metadata } from "next";
import { CustomerDispatches, CustomerFormPage } from "@/modules/sales";

export const metadata: Metadata = { title: "Cliente · INDAPO" };

export default async function Page({ params }: PageProps<"/clientes/[id]">) {
  const { id } = await params;
  return (
    <CustomerFormPage key={id} customerId={id}>
      <CustomerDispatches customerId={id} />
    </CustomerFormPage>
  );
}

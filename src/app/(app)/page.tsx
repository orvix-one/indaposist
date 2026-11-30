import { IntakeOverview } from "@/modules/intake";
import { HomeSummary } from "@/modules/reports";

export default function HomePage() {
  return (
    <IntakeOverview>
      <HomeSummary />
    </IntakeOverview>
  );
}

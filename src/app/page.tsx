import MarketingLanding from "@/components/landing/MarketingLanding";
import LandingMotion from "@/components/landing/LandingMotion";

export const metadata = {
  title: "TapMenu 3D · Restaurant operations, connected",
  description: "Digital menus, QR and NFC ordering, live kitchen tickets, table management and restaurant analytics in one connected workspace.",
};

export default function Home() {
  return <><LandingMotion /><MarketingLanding /></>;
}

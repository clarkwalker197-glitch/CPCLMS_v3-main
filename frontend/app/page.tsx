import type { Metadata } from "next";
import LandingExperience from "./LandingExperience";

const pageTitle = "Cordova Public College Library | Browse Books & Borrow";
const pageDescription =
  "Browse Cordova Public College's physical and digital library collection, learn how to borrow, and meet the library team.";

export const metadata: Metadata = {
  title: pageTitle,
  description: pageDescription,
  openGraph: {
    title: pageTitle,
    description: pageDescription,
    type: "website",
    locale: "en_PH",
  },
  twitter: {
    card: "summary",
    title: pageTitle,
    description: pageDescription,
  },
};

export default function Home() {
  return <LandingExperience />;
}

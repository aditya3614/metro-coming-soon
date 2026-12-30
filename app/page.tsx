import type { Metadata, Viewport } from "next";
import { Bodoni_Moda, Tilt_Neon } from "next/font/google";
import { Metro } from "@/designs/metro/Metro";

const display = Bodoni_Moda({ subsets: ["latin"], weight: "400" });
const neon = Tilt_Neon({ subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  title: "Aditya Dave, 2027",
  description: "Everything before 2027 was the trailer. Product design, software engineering and new projects by Aditya Dave.",
};
export const viewport: Viewport = { themeColor: "#07080a" };

export default function Page() {
  return <Metro font={display.style.fontFamily} neonFont={neon.style.fontFamily} />;
}

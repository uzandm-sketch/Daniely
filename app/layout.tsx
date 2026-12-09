import type {Metadata} from "next";
import type {CSSProperties} from "react";
import {golds} from "../lib/catalog";
import reference from "../lib/studio-materials.json";
import "./globals.css";

const swatchStyles = Object.fromEntries(golds.map(([gold]) => {
  const stops = [155, 216, 240, 184].map(light => {
    const rgb = reference.metal[gold as keyof typeof reference.metal].rgb[light];
    return "rgb(" + rgb.join(" ") + ")";
  });
  return ["--gold-" + gold, "linear-gradient(135deg," + stops.join(",") + ")"];
})) as CSSProperties;
export const metadata: Metadata={title:"DANIELY Fine Jewelry · Haute joaillerie sur commande",description:"Découvrez les solitaires, anneaux pavés et bagues halo DANIELY en or 14 ou 18 carats et diamants de laboratoire, sur commande à Ramat Gan.",icons:{icon:"/brand/daniely-monogram.png"}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="fr" style={swatchStyles}><body>{children}</body></html>}

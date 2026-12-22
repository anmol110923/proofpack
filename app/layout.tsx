import "@fontsource-variable/bricolage-grotesque"; import "@fontsource-variable/instrument-sans"; import "@fontsource/dm-serif-display"; import "@fontsource/bebas-neue";
import "@fontsource/pacifico"; import "@fontsource/space-mono/700.css"; import "@fontsource/poppins/700.css"; import "./globals.css";
export const metadata = { metadataBase: new URL("https://proofpack-three.vercel.app"), title: "Proofpack: 3D product mockups with client sign-off", description: "Turn a brief into a live 3D product mockup, refine it as a team, and get client approval on the exact version from one link." };
export default function Root({ children }: { children: React.ReactNode }) { return <html lang="en"><body>{children}</body></html>; }

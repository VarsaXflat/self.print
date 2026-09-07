import "./globals.css";
import { ThemeProvider } from "@/components/site/theme-provider";
import { Navbar } from "@/components/site/navbar";
import { Hero } from "@/components/print/hero";
export const metadata={title:"SELF-PRINTVD — Cetak Dokumen Online, Tanpa Ribet",description:"Platform cetak dokumen self-service."};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="id" suppressHydrationWarning><body><ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange><Navbar/><Hero/>{children}</ThemeProvider></body></html>}

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, FileText } from "lucide-react";
import { AccountFiles } from "@/components/storefront/account-files";
import { getServerAuthState } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Mis archivos",
  robots: { index: false, follow: false },
};

export default async function AccountFilesPage() {
  const auth = await getServerAuthState();
  if (auth.kind === "signed-out") redirect("/acceso?next=%2Fmi-cuenta%2Farchivos");

  return <main className="page-wrap">
    <Link href="/mi-cuenta" className="section-link"><ArrowLeft size={13} aria-hidden="true" /> Volver a mi espacio</Link>
    <div className="page-kicker"><FileText size={13} aria-hidden="true" /> CUENTA PERSONAL</div>
    <h1 className="page-title">Tus archivos.</h1>
    <p className="page-intro">Guarda documentos e imágenes privados y recupéralos desde cualquier dispositivo al iniciar sesión.</p>
    {auth.kind === "demo"
      ? <section className="account-panel"><h2>El almacenamiento requiere una cuenta autenticada.</h2><p>La sesión de demostración no guarda archivos ni representa una cuenta real.</p><Link className="section-link" href="/acceso">Iniciar sesión <ArrowRight size={13} aria-hidden="true" /></Link></section>
      : <AccountFiles />}
  </main>;
}

"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const links = [
  ["Catálogo", "/catalogo"], ["Categorías", "/categorias"], ["Marcas", "/marcas"],
  ["Selecciones", "/campanas"], ["PC Builder", "/configurador"], ["Empresas", "/empresas"],
  ["Mi espacio", "/mi-cuenta"], ["Mis pedidos", "/mi-cuenta?vista=pedidos"],
  ["Soporte", "/soporte"], ["Portal equipo", "/backoffice"],
] as const;

export function MobileStoreMenu() {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (detailsRef.current) detailsRef.current.open = false;
  }, [pathname]);

  return (
    <details className="mobile-store-menu" ref={detailsRef} onKeyDown={(event) => {
      if (event.key === "Escape" && detailsRef.current?.open) {
        detailsRef.current.open = false;
        detailsRef.current.querySelector("summary")?.focus();
      }
    }}>
      <summary aria-label="Menú de navegación"><Menu className="menu-open-icon" size={21} aria-hidden="true" /><X className="menu-close-icon" size={21} aria-hidden="true" /></summary>
      <nav className="mobile-menu-panel" aria-label="Navegación móvil">
        <span className="mobile-menu-heading">Explorar NODRIA</span>
        {links.map(([label, href]) => <Link key={href} href={href} onClick={() => { if (detailsRef.current) detailsRef.current.open = false; }}>{label}</Link>)}
      </nav>
    </details>
  );
}

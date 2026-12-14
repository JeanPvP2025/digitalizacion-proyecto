"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowRight, GitCompareArrows, Heart, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { ConnectedProductCard } from "@/components/storefront/connected-product-card";
import { ProductCard } from "@/components/storefront/product-card";
import { COMPARE_KEY, FAVORITES_KEY } from "@/components/storefront/store-interactions";
import { getStorePreferencesMode, mutateStorePreferences, readStorePreferences, refreshStorePreferences } from "@/lib/storefront/store-preferences";
import { formatPrice, type Product } from "@/lib/catalog";
import type { CatalogData } from "@/lib/catalog-mapping";

function safeIds(key: string): string[] {
  const state = readStorePreferences();
  return key === FAVORITES_KEY ? state.favorites : state.compareProductIds;
}

function CollectionUnavailable({ title, message }: { title: string; message: string }) {
  return (
    <main className="page-wrap">
      <p className="eyebrow">CATÁLOGO NODRIA</p>
      <h1 className="page-title">{title}<span className="title-period">.</span></h1>
      <p className="page-intro" role="alert">{message}</p>
      <button className="button button--dark" onClick={() => window.location.reload()} type="button">Volver a intentarlo</button>
    </main>
  );
}

export function FavoritesPage({ catalog }: { catalog: CatalogData }) {
  if (catalog.source === "error") {
    return <CollectionUnavailable message={catalog.message} title="Favoritos no disponibles" />;
  }
  return <FavoritesContents productsFromCatalog={catalog.products} source={catalog.source} />;
}

function FavoritesContents({ productsFromCatalog, source }: { productsFromCatalog: Product[]; source: "demo" | "supabase" }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [ready, setReady] = useState(false);
  const [announcement, setAnnouncement] = useState("Cargando tus favoritos.");
  const [storageMode, setStorageMode] = useState(getStorePreferencesMode());

  useEffect(() => {
    const sync = () => {
      const favoriteIds = new Set(safeIds(FAVORITES_KEY));
      const nextProducts = productsFromCatalog.filter((item) => favoriteIds.has(item.id));
      setStorageMode(getStorePreferencesMode());
      setProducts(nextProducts);
      setReady(true);
      setAnnouncement(`Tus favoritos se han cargado. ${nextProducts.length} ${nextProducts.length === 1 ? "producto" : "productos"}.`);
    };
    const failed = () => setAnnouncement("No se pudieron sincronizar tus favoritos. Comprueba la conexión e inténtalo de nuevo.");
    sync();
    window.addEventListener("nodria:favorites", sync);
    window.addEventListener("storage", sync);
    window.addEventListener("nodria:store-preferences-error", failed);
    void refreshStorePreferences().catch(() => undefined);
    return () => {
      window.removeEventListener("nodria:favorites", sync);
      window.removeEventListener("storage", sync);
      window.removeEventListener("nodria:store-preferences-error", failed);
    };
  }, [productsFromCatalog]);

  return (
    <main className="page-wrap">
      <p className="eyebrow">TU ESPACIO · COLECCIÓN PERSONAL</p>
      <h1 className="page-title">Tus favoritos<span className="title-period">.</span></h1>
      <p className="page-intro">Guarda aquí los productos que quieres seguir explorando. {storageMode === "shared" ? "La lista pertenece a tu cuenta y se comparte entre tus dispositivos." : "La lista de invitado se conserva en este navegador hasta que inicies sesión."}</p>
      {source === "demo" && <p className="page-intro" role="status">Los productos y precios de esta lista son datos de demostración local.</p>}
      <p aria-atomic="true" aria-live="polite" className="sr-only" role="status">{announcement}</p>
      {!ready ? <div className="empty-state">Cargando tu selección…</div> : products.length ? (
        <div className="product-grid collection-grid">
          {products.map((product, index) => source === "demo"
            ? <ProductCard key={product.id} product={product} index={index} />
            : <ConnectedProductCard key={product.id} product={product} index={index} />)}
        </div>
      ) : (
        <div className="empty-state">
          <span className="empty-mark"><Heart size={24} /></span>
          <h2>Guarda algo para volver a verlo.</h2>
          <p>En el catálogo encontrarás el control para guardar favoritos. {storageMode === "shared" ? "Tu colección se sincroniza con tu cuenta." : "La selección de invitado permanece en este navegador."}</p>
          <Link className="button button--dark" href="/catalogo">Explorar catálogo <ArrowRight size={14} /></Link>
        </div>
      )}
    </main>
  );
}

export function ComparePage({ catalog }: { catalog: CatalogData }) {
  if (catalog.source === "error") {
    return <CollectionUnavailable message={catalog.message} title="Comparador no disponible" />;
  }
  return <CompareContents productsFromCatalog={catalog.products} source={catalog.source} />;
}

function CompareContents({ productsFromCatalog, source }: { productsFromCatalog: Product[]; source: "demo" | "supabase" }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [ready, setReady] = useState(false);
  const [announcement, setAnnouncement] = useState("Cargando la comparativa.");
  const [storageMode, setStorageMode] = useState(getStorePreferencesMode());
  const [mutationPending, setMutationPending] = useState(false);

  useEffect(() => {
    const sync = () => {
      const ids = new Set(safeIds(COMPARE_KEY));
      const nextProducts = productsFromCatalog.filter((item) => ids.has(item.id));
      setStorageMode(getStorePreferencesMode());
      setProducts(nextProducts);
      setReady(true);
      setAnnouncement(`La comparativa se ha actualizado. ${nextProducts.length} ${nextProducts.length === 1 ? "producto" : "productos"}.`);
    };
    const failed = () => setAnnouncement("No se pudo sincronizar la comparativa. Comprueba la conexión e inténtalo de nuevo.");
    sync();
    window.addEventListener("nodria:compare", sync);
    window.addEventListener("storage", sync);
    window.addEventListener("nodria:store-preferences-error", failed);
    void refreshStorePreferences().catch(() => undefined);
    return () => {
      window.removeEventListener("nodria:compare", sync);
      window.removeEventListener("storage", sync);
      window.removeEventListener("nodria:store-preferences-error", failed);
    };
  }, [productsFromCatalog]);

  const remove = (id: string) => {
    setMutationPending(true);
    void mutateStorePreferences({ operation: "compare.remove", productId: id })
      .then(() => setAnnouncement("Producto retirado de la comparativa."))
      .catch(() => setAnnouncement("No se pudo retirar el producto. Comprueba la conexión e inténtalo de nuevo."))
      .finally(() => setMutationPending(false));
  };

  const add = async (id: string) => {
    if (getStorePreferencesMode() === "unknown" || getStorePreferencesMode() === "error") {
      try { await refreshStorePreferences(); }
      catch {
        setAnnouncement("No se pudo sincronizar la comparativa. Comprueba la conexión e inténtalo de nuevo.");
        return;
      }
    }
    const current = safeIds(COMPARE_KEY);
    if (current.length >= 4 || current.includes(id)) return;
    setMutationPending(true);
    void mutateStorePreferences({ operation: "compare.add", productId: id })
      .then(() => setAnnouncement("Producto añadido a la comparativa."))
      .catch(() => setAnnouncement("No se pudo añadir el producto. La comparativa admite hasta cuatro productos."))
      .finally(() => setMutationPending(false));
  };

  const attributes = [...new Set(products.flatMap((product) => product.specifications.map((spec) => spec.label)))];
  const sameCategory = products.length > 1 && products.every((product) => product.category === products[0].category);
  const compareChoices = productsFromCatalog.filter((product) => !products.some((selected) => selected.id === product.id)).slice(0, 5);

  return (
    <main className="page-wrap compare-page">
      <p className="eyebrow">DECIDE CON CLARIDAD{source === "demo" ? " · DEMO" : ""}</p>
      <h1 className="page-title">Comparador<span className="title-period">.</span></h1>
      <p className="page-intro">Compara especificaciones propias de cada producto. Añade hasta cuatro y revisa diferencias sin perder el contexto. {storageMode === "shared" ? "La selección pertenece a tu cuenta y se comparte entre dispositivos." : "La selección de invitado se conserva en este navegador."}</p>
      {source === "demo" && <p className="page-intro" role="status">Productos, precios y valoraciones de demostración local.</p>}
      <p aria-atomic="true" aria-live="polite" className="sr-only" role="status">{announcement}</p>
      {!ready ? <div className="empty-state">Cargando comparativa…</div> : products.length === 0 ? (
        <div className="empty-state">
          <span className="empty-mark"><GitCompareArrows size={24} /></span>
          <h2>Dos opciones. Una decisión mejor.</h2>
          <p>Añade productos desde el catálogo o elige una opción de la lista para empezar una comparación.</p>
          <Link className="button button--dark" href="/catalogo">Elegir productos</Link>
          {compareChoices.length > 0 && <div className="compare-add-row" aria-label="Añadir un producto para comparar">
            {compareChoices.slice(0, 5).map((product) => <button disabled={mutationPending} key={product.id} type="button" onClick={() => add(product.id)}>+ {product.name}</button>)}
          </div>}
        </div>
      ) : <>
        {products.length > 1 && !sameCategory && <div className="comparison-notice">Estás comparando categorías diferentes. Cada producto conserva sus especificaciones; elige productos de la misma categoría para una comparación técnica directa.</div>}
        <div aria-label="Tabla comparativa de productos" className="compare-table-wrap" role="region" tabIndex={0}>
          <table className="compare-table">
            <thead><tr><th scope="col">SELECCIÓN</th>{products.map((product) => <th key={product.id} scope="col">
              <Link href={`/producto/${product.slug}`}>
                {product.image ? <Image src={product.image} alt={product.imageAlt} width={240} height={180} unoptimized /> : <span className="product-photo-placeholder">Imagen no disponible</span>}
                <strong>{product.name}</strong>
              </Link>
              <small>{formatPrice(product.price)}</small>
              <button className="compare-remove" disabled={mutationPending} type="button" onClick={() => remove(product.id)}>Quitar</button>
            </th>)}</tr></thead>
            <tbody>
              <tr><th scope="row">CATEGORÍA</th>{products.map((product) => <td key={product.id}>{product.category}</td>)}</tr>
              <tr><th scope="row">VALORACIÓN</th>{products.map((product) => <td key={product.id}>{product.reviewCount > 0 ? <span className="compare-rating"><Star size={12} fill="currentColor" /> {product.rating.toFixed(1)} · {product.reviewCount} reseñas{source === "demo" ? " · demo" : ""}</span> : "Sin valoraciones"}</td>)}</tr>
              {attributes.map((attribute) => {
                const values = products.map((product) => product.specifications.find((spec) => spec.label === attribute)?.value ?? "—");
                const distinct = new Set(values.filter((value) => value !== "—")).size > 1;
                return <tr key={attribute}><th scope="row">{attribute.toUpperCase()}</th>{products.map((product, index) => <td className={distinct && values[index] !== "—" ? "is-different" : ""} key={product.id}>{values[index]}</td>)}</tr>;
              })}
              <tr><th scope="row">DISPONIBILIDAD</th>{products.map((product) => <td key={product.id}>{product.stock > 0 ? `${product.stock} unidades disponibles` : "Agotado"}</td>)}</tr>
            </tbody>
          </table>
        </div>
        <div className="compare-add-row" aria-label="Añadir otro producto">
          <span className="mono-label">AÑADIR A LA COMPARATIVA</span>
          {compareChoices.map((product) => <button disabled={mutationPending || products.length >= 4} key={product.id} title={products.length >= 4 ? "El comparador admite hasta cuatro productos." : undefined} type="button" onClick={() => add(product.id)}>+ {product.name}</button>)}
          {products.length >= 4 && <small>El comparador admite hasta cuatro productos.</small>}
        </div>
      </>}
    </main>
  );
}

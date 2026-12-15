"use client";

import { ArrowRight, Check, Heart, ShoppingBag } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { formatPrice, type Product } from "@/lib/catalog";
import type { PcBuilderCartLine } from "@/lib/pc-builder/cart";
import { getStorePreferencesMode, mutateStorePreferences, readStorePreferences, refreshStorePreferences } from "@/lib/storefront/store-preferences";

export { COMPARE_KEY, FAVORITES_KEY } from "@/lib/storefront/store-preferences";

export type CartLine = { id: string; variantId?: string; slug?: string; name: string; price: number; image?: string; sku?: string; quantity: number; type: "product" | "builder" };
// A fresh key prevents old synthetic NODRIA items remaining in a browser cart.
export const CART_KEY = "nodria.cart.v2";
const CART_OWNER_KEY = "nodria.cart.owner.v1";

type SharedCartMode = "unknown" | "browser" | "shared" | "error";
let cartMode: SharedCartMode = "unknown";
let cartRefresh: Promise<void> | null = null;

export function getCartMode() { return cartMode; }

function cartChanged() { window.dispatchEvent(new CustomEvent("nodria:cart")); }

function cartFailed(message: string) {
  window.dispatchEvent(new CustomEvent("nodria:cart-error", { detail: message }));
}

export function readCart(): CartLine[] {
  if (typeof window === "undefined") return [];
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(CART_KEY) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null).flatMap((item) => {
      if (typeof item.id !== "string" || typeof item.name !== "string" || typeof item.price !== "number" || typeof item.quantity !== "number") return [];
      return [{ id: item.id, name: item.name, price: item.price, quantity: Math.max(1, Math.min(99, Math.floor(item.quantity))), type: item.type === "builder" ? "builder" as const : "product" as const, ...(typeof item.variantId === "string" ? { variantId: item.variantId } : {}), ...(typeof item.slug === "string" ? { slug: item.slug } : {}), ...(typeof item.sku === "string" ? { sku: item.sku } : {}), ...(typeof item.image === "string" ? { image: item.image } : {}) }];
    });
  } catch { return []; }
}

function publishCart(lines: CartLine[]) {
  window.localStorage.setItem(CART_KEY, JSON.stringify(lines));
  cartChanged();
}

type CartIdentity = { variantId: string } | { productId: string };

function cartIdentity(line: CartLine): CartIdentity | null {
  if (line.variantId) return { variantId: line.variantId };
  if (line.type === "builder" && line.id.startsWith("variant:")) return { variantId: line.id.slice("variant:".length) };
  if (line.type === "product") return { productId: line.id };
  return null;
}

async function mutateSharedCart(body: unknown) {
  const response = await fetch("/api/storefront/cart", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
      ? result.error
      : "No se pudo guardar el carrito compartido.";
    throw new Error(message);
  }
}

function parseSharedCart(value: unknown): { mode: "shared"; owner: string; lines: CartLine[] } | { mode: "browser" } {
  if (typeof value !== "object" || value === null) throw new Error("Respuesta de carrito no válida.");
  if ("mode" in value && value.mode === "browser") return { mode: "browser" };
  if (!("mode" in value) || value.mode !== "shared" || !("owner" in value) || typeof value.owner !== "string" ||
      !("lines" in value) || !Array.isArray(value.lines)) throw new Error("Respuesta de carrito no válida.");
  const lines = value.lines.filter((line): line is CartLine => {
    if (typeof line !== "object" || line === null) return false;
    const item = line as Partial<CartLine>;
    return typeof item.id === "string" && typeof item.variantId === "string" && typeof item.name === "string" &&
      typeof item.price === "number" && Number.isFinite(item.price) && typeof item.quantity === "number" &&
      Number.isInteger(item.quantity) && (item.type === "product" || item.type === "builder");
  });
  if (lines.length !== value.lines.length) throw new Error("El carrito compartido contiene datos no válidos.");
  return { mode: "shared", owner: value.owner, lines };
}

/** Refresh the account cart from PostgreSQL; guest carts remain in this browser. */
export async function refreshCart() {
  if (typeof window === "undefined") return;
  if (cartRefresh) return cartRefresh;
  cartRefresh = (async () => {
    const response = await fetch("/api/storefront/cart", { cache: "no-store", headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("No se pudo sincronizar el carrito compartido.");
    const result = parseSharedCart(await response.json());
    if (result.mode === "browser") {
      const wasShared = cartMode === "shared" || window.localStorage.getItem(CART_OWNER_KEY) !== null;
      if (wasShared) {
        window.localStorage.removeItem(CART_KEY);
        window.localStorage.removeItem(CART_OWNER_KEY);
        cartChanged();
      }
      cartMode = "browser";
      return;
    }

    const previousOwner = window.localStorage.getItem(CART_OWNER_KEY);
    const guestLines = previousOwner ? [] : readCart();
    let lines = result.lines;
    if (previousOwner !== result.owner && lines.length === 0 && guestLines.length > 0) {
      const byIdentity = new Map<string, { identity: CartIdentity; quantity: number }>();
      for (const line of guestLines) {
        const itemIdentity = cartIdentity(line);
        if (!itemIdentity) continue;
        const key = "variantId" in itemIdentity ? `v:${itemIdentity.variantId}` : `p:${itemIdentity.productId}`;
        const current = byIdentity.get(key);
        byIdentity.set(key, { identity: itemIdentity, quantity: Math.min(10, (current?.quantity ?? 0) + line.quantity) });
      }
      if (byIdentity.size > 0) {
        await mutateSharedCart({ operation: "merge", items: [...byIdentity.values()].map(({ identity, quantity }) => ({ ...identity, quantity })) });
        const refreshed = await fetch("/api/storefront/cart", { cache: "no-store", headers: { Accept: "application/json" } });
        if (!refreshed.ok) throw new Error("No se pudo confirmar la importación del carrito.");
        const parsed = parseSharedCart(await refreshed.json());
        if (parsed.mode !== "shared" || parsed.owner !== result.owner) throw new Error("La sesión cambió durante la importación del carrito.");
        lines = parsed.lines;
      }
    }

    cartMode = "shared";
    window.localStorage.setItem(CART_OWNER_KEY, result.owner);
    publishCart(lines);
  })().catch((error: unknown) => {
    cartMode = "error";
    const message = error instanceof Error ? error.message : "No se pudo sincronizar el carrito compartido.";
    cartFailed(message);
    throw error;
  }).finally(() => { cartRefresh = null; });
  return cartRefresh;
}

async function ensureCartMode() {
  if (cartMode === "unknown" || cartMode === "error") await refreshCart();
  if (cartMode === "error") throw new Error("No se pudo sincronizar el carrito compartido. Actualiza la página y vuelve a intentarlo.");
}

export async function clearCart() {
  if (typeof window === "undefined") return;
  await ensureCartMode();
  if (cartMode === "shared") {
    await mutateSharedCart({ operation: "clear" });
    await refreshCart();
    return;
  }
  publishCart([]);
}

export async function setCartQuantity(line: CartLine, quantity: number) {
  if (typeof window === "undefined") return;
  await ensureCartMode();
  const safeQuantity = Math.max(0, Math.min(10, Math.floor(quantity)));
  if (cartMode === "shared") {
    const identity = cartIdentity(line);
    if (!identity) throw new Error("No se pudo identificar el artículo del carrito.");
    await mutateSharedCart({ operation: "set", item: { ...identity, quantity: safeQuantity } });
    await refreshCart();
    return;
  }
  publishCart(readCart().map((item) => item.id === line.id ? { ...item, quantity: safeQuantity } : item).filter((item) => item.quantity > 0));
}

export async function addToCart(product: Product, quantity = 1) {
  await ensureCartMode();
  if (cartMode === "shared") {
    await mutateSharedCart({ operation: "add", item: { productId: product.id, quantity: Math.min(10, Math.max(1, Math.floor(quantity))) } });
    await refreshCart();
    return;
  }
  const lines = readCart();
  const existing = lines.find((line) => line.id === product.id);
  if (existing) existing.quantity = Math.min(existing.quantity + quantity, 10, Math.max(1, product.stock));
  else lines.push({ type: "product", id: product.id, slug: product.slug, name: product.name, price: product.price, image: product.image, sku: product.modelNumber, quantity: Math.min(quantity, 10, Math.max(1, product.stock)) });
  publishCart(lines);
}

export async function addBuilderLinesToCart(builderLines: readonly PcBuilderCartLine[]) {
  await ensureCartMode();
  if (cartMode === "shared") {
    await mutateSharedCart({ operation: "addMany", items: builderLines.map((item) => ({ variantId: item.variantId, quantity: Math.min(10, Math.max(1, item.quantity)) })) });
    await refreshCart();
    return;
  }
  const lines = readCart();
  for (const item of builderLines) {
    const existing = lines.find((line) => line.variantId === item.variantId);
    if (existing) existing.quantity = Math.min(10, existing.quantity + item.quantity);
    else lines.push({ ...item, quantity: Math.min(10, item.quantity) });
  }
  publishCart(lines);
}

export function CartLink() {
  const [count, setCount] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const initialized = useRef(false);
  useEffect(() => {
    const update = () => {
      const nextCount = readCart().reduce((total, line) => total + line.quantity, 0);
      setCount(nextCount);
      if (initialized.current) {
        setAnnouncement(`Carrito actualizado: ${nextCount} ${nextCount === 1 ? "artículo" : "artículos"}.`);
      } else {
        initialized.current = true;
      }
    };
    update();
    window.addEventListener("nodria:cart", update);
    window.addEventListener("storage", update);
    return () => { window.removeEventListener("nodria:cart", update); window.removeEventListener("storage", update); };
  }, []);
  return <>
    <Link className="header-cart" href="/carrito" aria-label={`Carrito ${count} ${count === 1 ? "artículo" : "artículos"}`}>
      <ShoppingBag aria-hidden="true" size={18} strokeWidth={1.7} />
      <span className="header-cart-label">Carrito</span>
      <span className="cart-count">{count}</span>
    </Link>
    <span aria-atomic="true" aria-live="polite" className="sr-only" role="status">{announcement}</span>
  </>;
}

export function ProductActions({ product, compact = false }: { product: Product; compact?: boolean }) {
  const [saved, setSaved] = useState(false);
  const [added, setAdded] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addFailed, setAddFailed] = useState(false);
  const [compared, setCompared] = useState(false);
  const [preferencePending, setPreferencePending] = useState(false);
  const [preferenceError, setPreferenceError] = useState("");

  useEffect(() => {
    const sync = () => {
      const state = readStorePreferences();
      setSaved(state.favorites.includes(product.id));
      setCompared(state.compareProductIds.includes(product.id));
    };
    sync();
    window.addEventListener("nodria:favorites", sync);
    window.addEventListener("nodria:compare", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("nodria:favorites", sync);
      window.removeEventListener("nodria:compare", sync);
      window.removeEventListener("storage", sync);
    };
  }, [product.id]);

  const toggleFavorite = async () => {
    setPreferencePending(true);
    setPreferenceError("");
    try {
      if (getStorePreferencesMode() === "unknown" || getStorePreferencesMode() === "error") await refreshStorePreferences();
      const operation = readStorePreferences().favorites.includes(product.id) ? "favorite.remove" : "favorite.add";
      const state = await mutateStorePreferences({ operation, productId: product.id });
      setSaved(state.favorites.includes(product.id));
    } catch {
      setPreferenceError("No se pudo guardar el favorito. Comprueba tu conexión e inténtalo de nuevo.");
    } finally {
      setPreferencePending(false);
    }
  };

  const toggleCompare = async () => {
    setPreferencePending(true);
    setPreferenceError("");
    try {
      if (getStorePreferencesMode() === "unknown" || getStorePreferencesMode() === "error") await refreshStorePreferences();
      const operation = readStorePreferences().compareProductIds.includes(product.id) ? "compare.remove" : "compare.add";
      const state = await mutateStorePreferences({ operation, productId: product.id });
      setCompared(state.compareProductIds.includes(product.id));
    } catch {
      setPreferenceError("No se pudo actualizar la comparativa. Comprueba la conexión o el límite de cuatro productos.");
    } finally {
      setPreferencePending(false);
    }
  };

  return (
    <div className={`product-actions${compact ? " product-actions--compact" : ""}`}>
      <button className="button button--dark add-button" type="button" disabled={product.stock < 1 || adding} aria-busy={adding} onClick={() => {
        setAddFailed(false);
        setAdding(true);
        void addToCart(product).then(() => {
          setAdded(true);
          window.setTimeout(() => setAdded(false), 1700);
        }).catch(() => {
          setAdded(false);
          setAddFailed(true);
          window.setTimeout(() => setAddFailed(false), 2400);
        }).finally(() => setAdding(false));
      }}>
        {added ? <Check size={16} /> : <ShoppingBag size={16} />}
        {product.stock < 1 ? "No disponible" : adding ? "Guardando…" : addFailed ? "No se pudo guardar" : added ? "Añadido" : "Añadir al carrito"}
      </button>
      <button aria-label={saved ? "Quitar de favoritos" : "Guardar en favoritos"} aria-pressed={saved} className={`icon-button${saved ? " is-active" : ""}`} disabled={preferencePending} title={preferenceError || undefined} type="button" onClick={() => void toggleFavorite()}><Heart size={17} fill={saved ? "currentColor" : "none"} /></button>
      {!compact && <button aria-pressed={compared} className={`compare-mini${compared ? " is-active" : ""}`} disabled={preferencePending} title={preferenceError || undefined} type="button" onClick={() => void toggleCompare()}>{compared ? "En comparador" : "Comparar"}</button>}
      {preferenceError && <span className="product-action-error" role="alert">{preferenceError}</span>}
    </div>
  );
}

export function CartPage({ checkoutEnabled }: { checkoutEnabled: boolean }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  const [cartError, setCartError] = useState("");
  useEffect(() => {
    const update = () => setLines(readCart());
    const fail = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      setCartError(typeof detail === "string" ? detail : "No se pudo sincronizar el carrito compartido.");
    };
    update();
    void refreshCart().catch(() => undefined).finally(() => setReady(true));
    window.addEventListener("nodria:cart", update);
    window.addEventListener("storage", update);
    window.addEventListener("nodria:cart-error", fail);
    return () => {
      window.removeEventListener("nodria:cart", update);
      window.removeEventListener("storage", update);
      window.removeEventListener("nodria:cart-error", fail);
    };
  }, []);
  const subtotal = lines.reduce((total, line) => total + line.price * line.quantity, 0);
  const changeQuantity = (line: CartLine, quantity: number) => {
    setCartError("");
    void setCartQuantity(line, quantity).catch((error: unknown) => setCartError(error instanceof Error ? error.message : "No se pudo actualizar el carrito."));
  };
  const emptyCart = () => {
    setCartError("");
    void clearCart().catch((error: unknown) => setCartError(error instanceof Error ? error.message : "No se pudo vaciar el carrito."));
  };

  if (!ready) return <main className="page-wrap"><p className="eyebrow">TU SELECCIÓN</p><h1 className="page-title">Tu carrito</h1><div className="empty-state">Preparando tu selección…</div></main>;
  return (
    <main className="page-wrap cart-page">
      <p className="eyebrow">TU SELECCIÓN · {lines.reduce((total, line) => total + line.quantity, 0)} ARTÍCULOS</p>
      <h1 className="page-title">Tu carrito<span className="title-period">.</span></h1>
      {cartError && <p className="checkout-error" role="alert">{cartError}</p>}
      {lines.length === 0 ? <div className="empty-state"><span className="empty-mark"><ShoppingBag size={26} /></span><h2>Empieza por algo que te inspire.</h2><p>{getCartMode() === "shared" ? "Tu selección se guarda en tu cuenta y está disponible en tus dispositivos." : "Tu selección se guarda en este navegador mientras exploras NODRIA."}</p><Link className="button button--dark" href="/catalogo">Explorar tecnología</Link></div> : (
        <div className="cart-layout">
          <section className="cart-lines" aria-label="Artículos del carrito">
            {lines.map((line) => <article className="cart-line" key={line.id}>
              {line.image ? <Image src={line.image} alt="" width={88} height={88} unoptimized /> : <span className="cart-line-image-fallback" aria-hidden="true"><ShoppingBag size={21} /></span>}
              <div className="cart-line-info">{line.sku && <span className="mono-label">Modelo · {line.sku}</span>}{line.slug ? <Link href={`/producto/${line.slug}`}><h2>{line.name}</h2></Link> : <Link href={line.type === "builder" ? "/configurador" : "/catalogo"}><h2>{line.name}</h2></Link>}<span className="stock-status">{line.type === "builder" ? "Stock validado al confirmar" : "Disponibilidad validada al confirmar"}</span></div>
              <div className="quantity-control" aria-label={`Cantidad de ${line.name}`}><button aria-label="Reducir cantidad" type="button" onClick={() => changeQuantity(line, line.quantity - 1)}>−</button><span>{line.quantity}</span><button aria-label="Aumentar cantidad" type="button" onClick={() => changeQuantity(line, line.quantity + 1)}>+</button></div>
              <strong className="cart-line-price">{formatPrice(line.price * line.quantity)}</strong>
              <button className="remove-line" type="button" onClick={() => changeQuantity(line, 0)}>Eliminar</button>
            </article>)}
            <button className="text-button clear-cart" onClick={emptyCart} type="button">Vaciar carrito</button>
          </section>
          <aside className="cart-summary"><span className="mono-label">RESUMEN DEL PEDIDO</span><div><span>Productos</span><strong>{formatPrice(subtotal)}</strong></div><div><span>Envío</span><strong>Gratis</strong></div><p>El precio final y la disponibilidad se validan en el servidor antes de confirmar el pedido.</p><div className="summary-total"><span>Total estimado</span><strong>{formatPrice(subtotal)}</strong></div>{checkoutEnabled ? <><Link className="button button--accent checkout-button" href="/checkout">Continuar al pago <ArrowRight size={15} /></Link><span className="checkout-assurance">Pago de demostración sin cargo real.</span></> : <p className="checkout-assurance">Checkout no disponible temporalmente. Inténtalo más tarde.</p>}</aside>
        </div>
      )}
    </main>
  );
}

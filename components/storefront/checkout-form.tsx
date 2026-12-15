"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, Check, LoaderCircle, ShieldCheck } from "lucide-react";
import { checkoutResponseSchema, type CheckoutResponse } from "@/lib/commerce/contracts";
import type { CheckoutMode } from "@/lib/commerce/mode";
import { clearCart, getCartMode, readCart, refreshCart, type CartLine } from "@/components/storefront/store-interactions";
import { toCheckoutCartItems } from "@/lib/pc-builder/cart";
import { formatPrice } from "@/lib/catalog";

const IDEMPOTENCY_STORAGE_KEY = "nodria.checkout.idempotency.v1";

type CheckoutCustomer = {
  name: string;
  email: string;
  phone: string;
  address: string;
  postalCode: string;
  city: string;
  province: string;
};

const money = formatPrice;

function cartFingerprint(lines: CartLine[]) {
  return JSON.stringify(lines.map(({ id, variantId, quantity }) => ({ id, variantId, quantity })).sort((left, right) => left.id.localeCompare(right.id)));
}

type PurchaseMode = "account" | "guest";
type StoredCheckoutAttempt = { key: string; lines: CartLine[]; purchaseMode?: PurchaseMode };

function createIdempotencyKey() {
  const cryptoApi = globalThis.crypto;
  if (typeof cryptoApi.randomUUID === "function") return cryptoApi.randomUUID();
  const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function readStoredCheckoutAttempt(): StoredCheckoutAttempt | null {
  try {
    const stored: unknown = JSON.parse(window.sessionStorage.getItem(IDEMPOTENCY_STORAGE_KEY) ?? "null");
    if (typeof stored !== "object" || stored === null || !("key" in stored) || !("lines" in stored)) return null;
    const value = stored as { key?: unknown; lines?: unknown; purchaseMode?: unknown };
    if (typeof value.key !== "string" || !/^[0-9a-f-]{36}$/i.test(value.key) ||
        !Array.isArray(value.lines) || value.lines.length < 1 || value.lines.length > 64) return null;

    const lines = value.lines.flatMap((line): CartLine[] => {
      if (typeof line !== "object" || line === null) return [];
      const item = line as Partial<CartLine>;
      if (typeof item.id !== "string" || item.id.length < 1 || item.id.length > 160 ||
          typeof item.name !== "string" || item.name.length < 1 || item.name.length > 240 ||
          typeof item.price !== "number" || !Number.isFinite(item.price) || item.price < 0 ||
          typeof item.quantity !== "number" || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 10 ||
          (item.type !== "product" && item.type !== "builder") ||
          (item.variantId !== undefined && (typeof item.variantId !== "string" || item.variantId.length < 1 || item.variantId.length > 80)) ||
          (item.type === "builder" && typeof item.variantId !== "string") ||
          (item.sku !== undefined && (typeof item.sku !== "string" || item.sku.length > 160))) return [];
      return [{
        id: item.id,
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        type: item.type,
        ...(item.variantId ? { variantId: item.variantId } : {}),
        ...(item.sku ? { sku: item.sku } : {}),
      }];
    });
    if (lines.length !== value.lines.length) return null;
    const purchaseMode = value.purchaseMode === "guest" || value.purchaseMode === "account" ? value.purchaseMode : undefined;
    return { key: value.key, lines, purchaseMode };
  } catch {
    return null;
  }
}

function persistCheckoutAttempt(key: string, lines: CartLine[], purchaseMode: PurchaseMode) {
  try {
    // Keep only the item snapshot needed to resume; customer names, email, phone and address are never stored.
    window.sessionStorage.setItem(IDEMPOTENCY_STORAGE_KEY, JSON.stringify({
      key,
      purchaseMode,
      lines: lines.map(({ id, variantId, name, price, sku, quantity, type }) => ({ id, variantId, name, price, sku, quantity, type })),
    }));
  } catch {
    // The checkout can continue in memory when session storage is disabled.
  }
}

function getRequestIdempotencyKey(current: { key: string } | null) {
  return current?.key ?? readStoredCheckoutAttempt()?.key ?? createIdempotencyKey();
}

function clearRequestIdempotencyKey(key: string) {
  try {
    const stored: unknown = JSON.parse(window.sessionStorage.getItem(IDEMPOTENCY_STORAGE_KEY) ?? "null");
    if (typeof stored === "object" && stored !== null && "key" in stored && stored.key === key) {
      window.sessionStorage.removeItem(IDEMPOTENCY_STORAGE_KEY);
    }
  } catch {
    // The in-memory key is cleared by the caller even if storage is unavailable.
  }
}

export function CheckoutForm({ mode, signedIn }: { mode: CheckoutMode; signedIn: boolean }) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<CheckoutResponse | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [recoveredPendingAttempt, setRecoveredPendingAttempt] = useState(false);
  const idempotencyRef = useRef<{ key: string } | null>(null);

  useEffect(() => {
    const syncCart = () => {
      const recoveryLines = readStoredCheckoutAttempt()?.lines ?? [];
      if (recoveryLines.length > 0) {
        setCart(recoveryLines);
        setRecoveredPendingAttempt(true);
        return;
      }
      const currentLines = readCart();
      if (currentLines.length > 0) {
        setCart(currentLines);
        setRecoveredPendingAttempt(false);
        return;
      }
      setCart([]);
      setRecoveredPendingAttempt(false);
    };
    syncCart();
    void refreshCart().then(syncCart).catch(() => undefined);
    window.addEventListener("nodria:cart", syncCart);
    window.addEventListener("storage", syncCart);
    return () => {
      window.removeEventListener("nodria:cart", syncCart);
      window.removeEventListener("storage", syncCart);
    };
  }, []);

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const form = new FormData(event.currentTarget);
    const wasRecovering = Boolean(readStoredCheckoutAttempt() || idempotencyRef.current);
    setError("");
    let lines: CartLine[];
    try {
      await refreshCart();
      const currentLines = readCart();
      const recoveryLines = readStoredCheckoutAttempt()?.lines ?? [];
      lines = recoveryLines.length > 0 ? recoveryLines : currentLines;
      setCart(lines);
      setRecoveredPendingAttempt(recoveryLines.length > 0);
    } catch {
      setError("No se pudo sincronizar el carrito con el servidor. Conserva esta página e inténtalo de nuevo.");
      return;
    }
    if (lines.length === 0) { setError("El carrito está vacío. Añade un producto antes de finalizar el pedido."); return; }

    const customer: CheckoutCustomer = {
      name: String(form.get("name") ?? ""),
      email: String(form.get("email") ?? ""),
      phone: String(form.get("phone") ?? ""),
      address: String(form.get("address") ?? ""),
      postalCode: String(form.get("postalCode") ?? ""),
      city: String(form.get("city") ?? ""),
      province: String(form.get("province") ?? ""),
    };
    const items = toCheckoutCartItems(lines);
    const submittedCart = cartFingerprint(lines);
    const purchaseMode = readStoredCheckoutAttempt()?.purchaseMode ?? (signedIn ? "account" : "guest");

    setSubmitting(true);
    try {
      const idempotencyKey = getRequestIdempotencyKey(idempotencyRef.current);
      idempotencyRef.current = { key: idempotencyKey };
      persistCheckoutAttempt(idempotencyKey, lines, purchaseMode);
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items,
          customer,
          idempotencyKey,
          paymentMethod: "approved",
          ...(mode === "supabase" ? { purchaseMode } : {}),
        }),
      });
      const responseBody: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        if (response.status < 500 && !wasRecovering) {
          clearRequestIdempotencyKey(idempotencyKey);
          idempotencyRef.current = null;
          setRecoveredPendingAttempt(false);
        }
        const message = typeof responseBody === "object" && responseBody !== null && "error" in responseBody && typeof responseBody.error === "string"
          ? responseBody.error
          : "No se ha podido guardar el pedido.";
        throw new Error(message);
      }
      const parsed = checkoutResponseSchema.safeParse(responseBody);
      if (!parsed.success) throw new Error("La respuesta del checkout no se ha podido validar. Puedes reintentar con la misma referencia.");

      const checkoutResult = parsed.data;
      if (checkoutResult.mode === "supabase" && checkoutResult.orderStatus === "pending_payment") {
        setError(checkoutResult.message);
        return;
      }

      setResult(checkoutResult);
      clearRequestIdempotencyKey(idempotencyKey);
      idempotencyRef.current = null;
      setRecoveredPendingAttempt(false);
      if ((checkoutResult.mode === "supabase" && checkoutResult.orderStatus !== "pending_payment") ||
          (checkoutResult.mode === "demo" && (checkoutResult.paymentStatus === "approved" || checkoutResult.paymentStatus === "processing"))) {

        if (cartFingerprint(readCart()) === submittedCart) {
          if (getCartMode() === "shared") {
            void refreshCart().then(() => setCart(readCart())).catch(() => setCart([]));
          } else {
            await clearCart();
            setCart([]);
          }
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se ha podido completar el pedido. Inténtalo de nuevo.");
    } finally {
      setSubmitting(false);
    }
  }

  if (cart.length === 0 && !result) {
    return (
      <section className="empty-state checkout-empty-state" role="status">
        <p className="eyebrow">TU PEDIDO</p>
        <h2>Tu carrito está vacío.</h2>
        <p>Elige los productos que quieras y vuelve aquí para confirmar tu pedido de demostración.</p>
        <Link className="button button--dark" href="/catalogo">Volver al catálogo <ArrowRight size={14} aria-hidden="true" /></Link>
      </section>
    );
  }

  if (result?.mode === "supabase") {
    const approved = result.paymentStatus === "approved";
    const headline = approved ? "Tu pedido está confirmado." : "No se pudo confirmar el pedido.";
    return <section className="order-confirmation" aria-live="polite">
      <span className={`confirmation-mark${approved ? "" : " confirmation-mark--muted"}`}>{approved ? <Check size={24} /> : <AlertCircle size={22} />}</span>
      <p className="eyebrow">PEDIDO · {result.paymentStatus.toUpperCase()}</p>
      <h1>{headline}</h1>
      <p>{result.message} El servidor confirmó el total con el catálogo actual: <strong>{money(result.total)}</strong>.</p>
      <span className="order-id">REFERENCIA · {result.orderNumber}</span>
      <span className="order-id">ESTADO · {result.orderStatus}</span>
      {result.guest
        ? <div className="confirmation-actions"><Link className="button button--accent" href="/catalogo">Volver al catálogo <ArrowRight size={14} /></Link></div>
        : <div className="confirmation-actions"><Link className="button button--accent" href={`/mi-cuenta/pedidos/${result.orderId}`}>Ver detalle del pedido <ArrowRight size={14} /></Link><Link className="button button--dark" href="/mi-cuenta">Ver mi espacio</Link></div>}
      <div className="demo-payment-warning"><ShieldCheck size={13} /> Pedido guardado. El pago es una simulación: no hay cargo ni se solicitan datos de tarjeta.</div>
    </section>;
  }

  if (result?.mode === "demo") {
    return <section className="order-confirmation" aria-live="polite"><span className="confirmation-mark"><Check size={24} /></span><p className="eyebrow">PEDIDO DE DEMOSTRACIÓN · CONFIRMADO</p><h1>Tu pedido está confirmado.</h1><p>{result.message}</p><span className="order-id">REFERENCIA · {result.orderNumber}</span><div className="confirmation-actions"><Link className="button button--accent" href="/mi-cuenta">Ver mi espacio <ArrowRight size={14} /></Link></div><div className="demo-payment-warning"><ShieldCheck size={13} /> No se ha realizado ningún cargo y nunca se solicitan datos de tarjeta.</div></section>;
  }

  return (
    <form className="checkout-layout" onSubmit={submit}>
      <div className="checkout-main">
        <div className="checkout-steps"><span className="checkout-step"><i>1</i> CARRITO</span><span className="checkout-step active"><i>2</i> ENTREGA Y PAGO</span><span className="checkout-step"><i>3</i> CONFIRMACIÓN</span></div>
        <p className="checkout-auth-note">Usa datos ficticios para la entrega. No se enviará el pedido ni se realizará ningún cargo.</p>
        {recoveredPendingAttempt && <p className="checkout-auth-note" role="status">No se pudo confirmar el resultado del intento anterior. Conservamos temporalmente los artículos y la referencia para que puedas reintentar sin duplicar el pedido; vuelve a introducir los mismos datos de entrega.</p>}
        {mode === "supabase" && !recoveredPendingAttempt && (signedIn
          ? <p className="checkout-auth-note">Comprarás con tu cuenta. El pedido aparecerá en tu espacio personal.</p>
          : <section className="checkout-auth-options" aria-label="Cómo comprar">
            <h2>¿Cómo quieres comprar?</h2>
            <p><strong>Comprar como invitado</strong> · Continúa con tus datos de entrega sin crear una cuenta.</p>
            <div className="checkout-auth-links">
              <Link className="button button--dark" href="/acceso?next=%2Fcheckout">Iniciar sesión</Link>
              <Link className="button button--dark" href="/acceso?modo=registro&next=%2Fcheckout">Crear cuenta</Link>
            </div>
          </section>)}
        {mode === "unavailable" && <p className="checkout-error" role="status">La finalización de pedidos no está disponible en este momento.</p>}
        <section className="form-section"><h2>¿A quién enviamos el pedido?</h2><div className="form-grid"><div className="field"><label htmlFor="name">Nombre y apellidos</label><input id="name" name="name" autoComplete="name" required defaultValue="Alex García" /></div><div className="field"><label htmlFor="email">Correo electrónico</label><input id="email" name="email" type="email" autoComplete="email" required defaultValue={mode === "demo" ? "alex.garcia@demo.nodria.test" : ""} /></div><div className="field"><label htmlFor="phone">Teléfono</label><input id="phone" name="phone" type="tel" autoComplete="tel" defaultValue={mode === "demo" ? "600 000 000" : ""} /></div><div className="field field--wide"><label htmlFor="address">Dirección de entrega y facturación</label><input id="address" name="address" autoComplete="street-address" required defaultValue="Calle de la Innovación, 12" /></div><div className="field"><label htmlFor="postalCode">Código postal</label><input id="postalCode" name="postalCode" autoComplete="postal-code" inputMode="numeric" required defaultValue={mode === "demo" ? "28013" : ""} pattern="[0-9]{5}" title="Introduce un código postal de cinco cifras" /></div><div className="field"><label htmlFor="city">Municipio</label><input id="city" name="city" autoComplete="address-level2" required defaultValue={mode === "demo" ? "Madrid" : ""} /></div><div className="field"><label htmlFor="province">Provincia</label><input id="province" name="province" autoComplete="address-level1" required defaultValue={mode === "demo" ? "Madrid" : ""} /></div></div></section>
        <section className="form-section"><h2>Método de pago</h2><p className="payment-intro">El pago de demostración NODRIA se aprobará automáticamente al confirmar el pedido.</p><div className="checkout-payments"><div className="payment-option payment-option--active"><span className="payment-option-copy"><strong>Pago de demostración</strong><small>Confirmación inmediata · sin datos bancarios</small></span><Check aria-hidden="true" size={17} /></div></div><p className="demo-payment-warning"><ShieldCheck size={13} /> Entorno académico: no se realiza ningún cargo, no introduzcas datos de tarjeta y el pedido no se enviará.</p></section>
        {error && <p className="checkout-error" role="alert">{error}</p>}
        <button className="button button--accent checkout-submit" type="submit" disabled={submitting || mode === "unavailable" || cart.length === 0 || subtotal <= 0}>{submitting ? <><LoaderCircle className="spin-icon" size={15} /> Confirmando pedido…</> : <>Confirmar pedido <ArrowRight size={15} /></>}</button>
      </div>
      <aside className="cart-summary"><span className="mono-label">TU PEDIDO</span>{cart.map((item) => <div className="checkout-summary-line" key={item.id}><span>{item.quantity} × {item.name}</span><strong>{money(item.price * item.quantity)}</strong></div>)}<div><span>Productos</span><strong>{money(subtotal)}</strong></div><div><span>Envío</span><strong>Gratis</strong></div><div><span>IVA</span><strong>Incluido</strong></div><div className="summary-total"><span>Total</span><strong>{money(subtotal)}</strong></div><span className="checkout-assurance">{mode === "supabase" ? "El servidor confirma el importe final." : "Precios de demostración con impuestos incluidos."}</span></aside>
    </form>
  );
}

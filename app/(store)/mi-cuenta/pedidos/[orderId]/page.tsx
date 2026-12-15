import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, Package, ReceiptText } from "lucide-react";
import { z } from "zod";
import { getServerAuthState } from "@/lib/supabase/auth";
import { getDemoOrderRecords } from "@/lib/server/demo-orders";
import { DEMO_SESSION_COOKIE, verifyDemoSession } from "@/lib/server/demo-session";
import { orderStatusLabel } from "@/lib/commerce/order-labels";
import styles from "./order-detail.module.css";

export const metadata: Metadata = { title: "Detalle del pedido", robots: { index: false, follow: false } };

const eventLabels: Record<string, string> = {
  order_created: "Pedido creado", payment_paid: "Pago de demostración confirmado",
  payment_failed: "Pago rechazado", payment_processing: "Pago en proceso",
  order_picking_started: "Preparación iniciada", order_packed: "Pedido empaquetado",
  order_shipped: "Pedido enviado", order_delivered: "Pedido entregado",
  business_order_created: "Pedido empresarial emitido",
};

type OrderLine = { name: string; sku: string; quantity: number; unitPrice: number; total: number };
type Detail = {
  number: string; status: string; date: string; currency: string; lines: OrderLine[];
  subtotal: number; tax: number; shipping: number; discount: number; total: number;
  events: Array<{ label: string; date: string }>;
};

function money(value: number, currency: string) {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency }).format(value);
}

function date(value: string) {
  return new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeZone: "Europe/Madrid" }).format(new Date(value));
}

export default async function CustomerOrderPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  if (!z.uuid().safeParse(orderId).success) notFound();
  const auth = await getServerAuthState();
  if (auth.kind === "signed-out") redirect(`/acceso?next=${encodeURIComponent(`/mi-cuenta/pedidos/${orderId}`)}`);

  let detail: Detail | null = null;
  let unavailable = false;
  if (auth.kind === "demo") {
    const session = verifyDemoSession((await cookies()).get(DEMO_SESSION_COOKIE)?.value);
    const records = await getDemoOrderRecords();
    const order = records.find((item) => item.id === orderId &&
      (session?.orderIds.includes(item.id) || item.customer.email.toLowerCase() === "alex.garcia@demo.nodria.test"));
    if (order) detail = {
      number: order.orderNumber, status: order.status, date: order.createdAt, currency: order.currency,
      lines: order.items.map((item) => ({ name: item.name, sku: item.sku, quantity: item.quantity, unitPrice: item.unitPrice, total: item.lineTotal })),
      subtotal: order.subtotal, tax: order.tax, shipping: order.shipping, discount: 0, total: order.total,
      events: order.timeline.map((event) => ({ label: event.label, date: event.createdAt })),
    };
  } else {
    // Staff may have wider RLS access. This customer view always requires ownership.
    const order = await auth.supabase.from("orders")
      .select("id,order_number,status,placed_at,currency,subtotal,tax_total,shipping_total,discount_total,grand_total")
      .eq("id", orderId).eq("customer_id", auth.user.id).maybeSingle();
    if (order.error) unavailable = true;
    else if (!order.data) notFound();
    else {
      const [lines, events] = await Promise.all([
        auth.supabase.from("order_items").select("product_name,product_sku,quantity,unit_price,line_total").eq("order_id", orderId).order("created_at"),
        auth.supabase.from("order_events").select("event_key,occurred_at").eq("order_id", orderId).order("occurred_at"),
      ]);
      if (lines.error || events.error) unavailable = true;
      else {
        const row = order.data;
        detail = {
          number: row.order_number, status: row.status, date: row.placed_at, currency: row.currency,
          subtotal: Number(row.subtotal), tax: Number(row.tax_total), shipping: Number(row.shipping_total),
          discount: Number(row.discount_total), total: Number(row.grand_total),
          lines: (lines.data ?? []).map((line) => ({ name: line.product_name, sku: line.product_sku, quantity: Number(line.quantity), unitPrice: Number(line.unit_price), total: Number(line.line_total) })),
          events: (events.data ?? []).flatMap((event) => eventLabels[event.event_key] ? [{ label: eventLabels[event.event_key], date: event.occurred_at }] : []),
        };
      }
    }
  }
  if (!detail && !unavailable) notFound();

  return <main className={styles.page}>
    <Link className={styles.back} href="/mi-cuenta?vista=pedidos"><ArrowLeft size={16} /> Mis pedidos</Link>
    {unavailable || !detail ? <section className={styles.panel} role="alert"><h1>Pedido no disponible</h1><p>No se pudo cargar el detalle. Inténtalo de nuevo más tarde.</p></section> : <>
      <header className={styles.heading}><p>MI ESPACIO · PEDIDOS</p><h1>{detail.number}</h1><div><span className={styles.status}>{orderStatusLabel(detail.status)}</span><span>Realizado el {date(detail.date)}</span></div></header>
      <div className={styles.layout}>
        <div>
          <section className={styles.panel}><h2><Package size={20} /> Artículos del pedido</h2>
            {detail.lines.length ? <ul className={styles.lines}>{detail.lines.map((line, index) => <li key={`${line.sku}-${index}`}><div><strong>{line.name}</strong><small>SKU {line.sku} · Cantidad {line.quantity}</small><small>{money(line.unitPrice, detail.currency)} / unidad</small></div><b>{money(line.total, detail.currency)}</b></li>)}</ul> : <p>No hay artículos disponibles para mostrar.</p>}
          </section>
          <section className={styles.panel}><h2>Seguimiento</h2>
            {detail.events.length ? <ol className={styles.events}>{detail.events.map((event, index) => <li key={`${event.date}-${index}`}><strong>{event.label}</strong><time dateTime={event.date}>{date(event.date)}</time></li>)}</ol> : <p>Aún no hay eventos públicos disponibles.</p>}
          </section>
        </div>
        <aside className={styles.panel}><h2><ReceiptText size={20} /> Resumen</h2>
          <dl className={styles.totals}>
            {[["Subtotal", detail.subtotal], ["Impuestos", detail.tax], ["Envío", detail.shipping], ["Descuento", -detail.discount], ["Total", detail.total]].map(([label, amount]) => <div key={label}><dt>{label}</dt><dd>{money(Number(amount), detail.currency)}</dd></div>)}
          </dl>
          <p>Los pagos de NODRIA son simulados.</p>
          <Link className={styles.support} href="/soporte">Solicitar ayuda <ArrowRight size={15} /></Link>
        </aside>
      </div>
    </>}
  </main>;
}

const orderStatuses: Record<string, string> = {
  pending_payment: "Pendiente de pago", paid: "Pago confirmado", processing: "En preparación",
  shipped: "Enviado", delivered: "Entregado", cancelled: "Cancelado", refunded: "Reembolsado",
  confirmed: "Confirmado", payment_processing: "Pago en proceso", pending: "Pendiente",
};

export function orderStatusLabel(status: string) {
  return orderStatuses[status] ?? status.replaceAll("_", " ");
}

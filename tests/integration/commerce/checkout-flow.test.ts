import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const checkoutMocks = vi.hoisted(() => ({
  createUserClient: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: checkoutMocks.createUserClient,
}));

type CheckoutRoute = typeof import("@/app/api/checkout/route");
type CheckoutBody = {
  items: Array<{ productId: string; quantity: number } | { variantId: string; quantity: number }>;
  idempotencyKey: string;
  customer: {
    name: string;
    email: string;
    phone: string;
    address: string;
    postalCode: string;
    city: string;
    province: string;
  };
  paymentMethod: "approved" | "declined" | "insufficient_funds" | "processing" | "temporary_error";
};

const customer = {
  name: "Alex García",
  email: "alex.garcia@demo.nodria.test",
  phone: "600 000 000",
  address: "Calle de la Innovación, 12",
  postalCode: "28013",
  city: "Madrid",
  province: "Madrid",
};

let checkout: CheckoutRoute;

function makeBody(overrides: Partial<CheckoutBody> = {}): CheckoutBody {
  return {
    items: [{ productId: "pr_loom27", quantity: 1 }],
    idempotencyKey: randomUUID(),
    customer,
    paymentMethod: "approved",
    ...overrides,
  };
}

const variantId = "11111111-1111-4111-8111-111111111111";

type MockVariantRow = {
  id: string;
  product_id: string;
  is_active: boolean;
  attributes?: Record<string, unknown>;
  products: { is_published: boolean };
};

function makeConnectedClients(options: {
  paymentResults?: Array<{ data: unknown; error: unknown }>;
  rejectSecondPlace?: boolean;
  variants?: MockVariantRow[];
} = {}) {
  const userId = randomUUID();
  const orderId = randomUUID();
  const cartId = randomUUID();
  let orderExists = false;
  let placeCallCount = 0;
  let orderCreateCount = 0;
  let cartCreateCount = 0;
  let cartItems: Array<{ variant_id: string; quantity: number }> = [];
  const placeOrderArgs: Array<Record<string, unknown>> = [];
  const paymentArgs: Array<Record<string, unknown>> = [];
  const variantSelects: string[] = [];
  const variants = options.variants ?? [{
    id: variantId,
    product_id: "pr_loom27",
    is_active: true,
    products: { is_published: true },
  }];
  const paymentResults = [...(options.paymentResults ?? [{ data: "paid", error: null }])];

  const query = (result: unknown, table = "") => {
    let currentData = result;
    const filterRows = (predicate: (row: Record<string, unknown>) => boolean) => {
      if (Array.isArray(currentData)) currentData = currentData.filter((row) => predicate(row as Record<string, unknown>));
    };
    const value = {
      select: (columns?: string) => {
        if (columns && result === variants) variantSelects.push(columns);
        return value;
      },
      eq: (column: string, expected: unknown) => {
        filterRows((row) => {
          const actual = column === "products.is_published"
            ? (row.products as { is_published?: unknown } | undefined)?.is_published
            : row[column];
          return actual === expected;
        });
        return value;
      },
      in: (column: string, expected: unknown[]) => {
        filterRows((row) => expected.includes(row[column]));
        return value;
      },
      insert: () => {
        if (table === "carts") cartCreateCount += 1;
        return value;
      },
      delete: () => value,
      upsert: (rows: Array<{ variant_id: string; quantity: number }>) => {
        cartItems = rows;
        return value;
      },
      maybeSingle: async () => ({ data: currentData, error: null }),
      single: async () => ({ data: { id: cartId }, error: null }),
      then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => Promise.resolve({ data: currentData, error: null }).then(resolve, reject),
    };
    return value;
  };

  const userClient = {
    auth: { getUser: async () => ({ data: { user: { id: userId } }, error: null }) },
    from: (table: string) => {
      if (table === "orders") return query(orderExists ? {
        id: orderId,
        order_number: "NOD-20261007-ABCDEF1234",
        status: "pending_payment",
        grand_total: "629.00",
        currency: "EUR",
      } : null);
      if (table === "product_variants") return query(variants, table);
      if (table === "carts") return query(null, table);
      if (table === "cart_items") return query(cartItems.map(({ variant_id }) => ({ variant_id })), table);
      throw new Error(`Unexpected table ${table}`);
    },
    rpc: async (name: string, args: Record<string, unknown>) => {
      if (name === "get_or_create_my_cart") {
        cartCreateCount += 1;
        return { data: cartId, error: null };
      }
      if (name === "find_checkout_order") {
        if (!orderExists) return { data: [], error: null };
        const initial = placeOrderArgs[0];
        const payloadMatches = JSON.stringify(args.p_items) === JSON.stringify(initial.p_items)
          && JSON.stringify(args.p_shipping_address) === JSON.stringify(initial.p_shipping_address)
          && JSON.stringify(args.p_billing_address) === JSON.stringify(initial.p_billing_address);
        if (options.rejectSecondPlace && !payloadMatches) {
          return { data: null, error: { code: "23505", message: "Checkout idempotency key was reused with a different payload" } };
        }
        return { data: [{ order_id: orderId, order_number: "NOD-20261007-ABCDEF1234", status: "pending_payment", grand_total: "629.00", currency: "EUR" }], error: null };
      }
      if (name === "resolve_my_demo_payment") {
        paymentArgs.push(args);
        return paymentResults.shift() ?? { data: "paid", error: null };
      }
      if (name !== "place_order_from_checkout") throw new Error(`Unexpected user RPC ${name}`);
      placeCallCount += 1;
      placeOrderArgs.push(args);
      if (options.rejectSecondPlace && placeCallCount > 1) {
        return { data: null, error: { code: "23505", message: "Checkout idempotency key was reused with a different payload" } };
      }
      if (!orderExists) {
        orderExists = true;
        orderCreateCount += 1;
      }
      return {
        data: [{ order_id: orderId, order_number: "NOD-20261007-ABCDEF1234", grand_total: "629.00", currency: "EUR" }],
        error: null,
      };
    },
  };

  return { userId, orderId, userClient, placeOrderArgs, paymentArgs, variantSelects, getOrderCreateCount: () => orderCreateCount, getCartCreateCount: () => cartCreateCount };
}

function request(body: unknown) {
  return checkout.POST(new Request("http://localhost/api/checkout", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }));
}

describe("connected Supabase checkout", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEMO_MODE", "false");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:56201");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test-publishable-key");
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    checkout = await import("@/app/api/checkout/route");
  });

  it("places a guest order through the restricted guest RPC using server-resolved variants", async () => {
    const clients = makeConnectedClients();
    const rpc = vi.fn().mockResolvedValue({
      data: [{ order_id: clients.orderId, order_number: "NOD-20261007-ABCDEF1234", grand_total: "629.00", currency: "EUR" }],
      error: null,
    });
    checkoutMocks.createUserClient.mockResolvedValue({
      ...clients.userClient,
      auth: { getUser: async () => ({ data: { user: null }, error: { name: "AuthSessionMissingError" } }) },
      rpc,
    });
    const body = makeBody({ items: [{ variantId, quantity: 1 }] });
    const response = await request({ ...body, purchaseMode: "guest" });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ guest: true, orderId: clients.orderId, orderStatus: "paid" });
    expect(rpc).toHaveBeenCalledOnce();
    expect(rpc).toHaveBeenCalledWith("checkout_as_guest", {
      p_key: body.idempotencyKey,
      p_items: [{ variant_id: variantId, quantity: 1 }],
      p_address: expect.objectContaining({ email: customer.email, countryCode: "ES" }),
    });
  });

  it("requires explicit guest mode and rejects a guest retry after signing in", async () => {
    const clients = makeConnectedClients();
    checkoutMocks.createUserClient.mockResolvedValue({
      ...clients.userClient,
      auth: { getUser: async () => ({ data: { user: null }, error: { name: "AuthSessionMissingError" } }) },
    });
    expect((await request(makeBody())).status).toBe(401);
    checkoutMocks.createUserClient.mockResolvedValue(clients.userClient);
    expect((await request({ ...makeBody(), purchaseMode: "guest" })).status).toBe(409);
    expect(clients.getOrderCreateCount()).toBe(0);
  });

  it("creates one order from server-priced data and settles an approved payment", async () => {
    const clients = makeConnectedClients();
    checkoutMocks.createUserClient.mockResolvedValue(clients.userClient);

    const response = await request(makeBody());
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body).toMatchObject({
      mode: "supabase",
      orderId: clients.orderId,
      paymentStatus: "approved",
      orderStatus: "paid",
      total: 629,
      currency: "EUR",
    });
    expect(clients.getOrderCreateCount()).toBe(1);
    expect(clients.getCartCreateCount()).toBe(1);
    expect(clients.placeOrderArgs[0]).toMatchObject({
      p_items: [{ variant_id: "11111111-1111-4111-8111-111111111111", quantity: 1 }],
      p_shipping_address: expect.objectContaining({ postalCode: "28013", countryCode: "ES" }),
      p_billing_address: expect.objectContaining({ postalCode: "28013", countryCode: "ES" }),
    });
    expect(clients.paymentArgs[0]).toEqual({
      p_order_id: clients.orderId,
      p_idempotency_key: expect.any(String),
    });
  });

  it("uses the explicitly selected variant and sends only its ID and quantity to the RPC", async () => {
    const clients = makeConnectedClients();
    checkoutMocks.createUserClient.mockResolvedValue(clients.userClient);

    const response = await request(makeBody({ items: [{ variantId, quantity: 2 }] }));
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.total).toBe(629);
    expect(clients.placeOrderArgs[0].p_items).toEqual([{ variant_id: variantId, quantity: 2 }]);
    expect(clients.variantSelects).toEqual(["id,product_id,is_active,attributes,products!inner(is_published)"]);
    expect(JSON.stringify(clients.placeOrderArgs[0].p_items)).not.toMatch(/price|stock/i);
  });

  it.each([
    ["does not exist", []],
    ["is inactive", [{ id: variantId, product_id: "pr_loom27", is_active: false, products: { is_published: true } }]],
    ["belongs to an unpublished product without pc_builder attributes", [{ id: variantId, product_id: "pr_loom27", is_active: true, products: { is_published: false } }]],
  ] as const)("rejects an explicitly selected variant that %s", async (_description, variants) => {
    const clients = makeConnectedClients({ variants: [...variants] });
    checkoutMocks.createUserClient.mockResolvedValue(clients.userClient);

    const response = await request(makeBody({ items: [{ variantId, quantity: 1 }] }));

    expect(response.status).toBe(409);
    expect((await response.json()).error).toContain("variante seleccionada");
    expect(clients.placeOrderArgs).toHaveLength(0);
  });

  it("accepts an authorized PC Builder component variant when its product is unpublished", async () => {
    const pcBuilderVariantId = "33333333-3333-4333-8333-333333333333";
    const clients = makeConnectedClients({
      variants: [{
        id: pcBuilderVariantId,
        product_id: "ref-cpu-test",
        is_active: true,
        attributes: { pc_builder: { category: "cpu", socket: "AM5" } },
        products: { is_published: false },
      }],
    });
    checkoutMocks.createUserClient.mockResolvedValue(clients.userClient);

    const response = await request(makeBody({ items: [{ variantId: pcBuilderVariantId, quantity: 1 }] }));
    expect(response.status).toBe(201);
    expect(clients.placeOrderArgs[0].p_items).toEqual([{ variant_id: pcBuilderVariantId, quantity: 1 }]);
  });

  it("keeps the legacy productId input only when it resolves to one sellable variant", async () => {
    const clients = makeConnectedClients({ variants: [
      { id: variantId, product_id: "pr_loom27", is_active: true, products: { is_published: true } },
      { id: "22222222-2222-4222-8222-222222222222", product_id: "pr_another", is_active: true, products: { is_published: true } },
    ] });
    checkoutMocks.createUserClient.mockResolvedValue(clients.userClient);

    const response = await request(makeBody());

    expect(response.status).toBe(201);
    expect(clients.placeOrderArgs[0].p_items).toEqual([{ variant_id: variantId, quantity: 1 }]);
  });

  it("rejects a legacy productId that resolves to multiple sellable variants", async () => {
    const clients = makeConnectedClients({ variants: [
      { id: variantId, product_id: "pr_loom27", is_active: true, products: { is_published: true } },
      { id: "22222222-2222-4222-8222-222222222222", product_id: "pr_loom27", is_active: true, products: { is_published: true } },
    ] });
    checkoutMocks.createUserClient.mockResolvedValue(clients.userClient);

    const response = await request(makeBody());

    expect(response.status).toBe(409);
    expect((await response.json()).error).toContain("varias configuraciones");
    expect(clients.placeOrderArgs).toHaveLength(0);
  });

  it("rejects invalid quantities before creating or pricing a cart", async () => {
    const clients = makeConnectedClients();
    checkoutMocks.createUserClient.mockResolvedValue(clients.userClient);

    const response = await request(makeBody({ items: [{ variantId, quantity: 11 }] }));

    expect(response.status).toBe(400);
    expect(clients.placeOrderArgs).toHaveLength(0);
  });

  it("rejects PC Builder fixture IDs in the connected checkout", async () => {
    const clients = makeConnectedClients();
    checkoutMocks.createUserClient.mockResolvedValue(clients.userClient);

    const response = await request(makeBody({ items: [{ productId: "builder:cpu-amd", quantity: 1 }] }));

    expect(response.status).toBe(409);
    expect((await response.json()).error).toContain("checkout demo local");
    expect(clients.variantSelects).toHaveLength(1);
    expect(clients.placeOrderArgs).toHaveLength(0);
  });

  it("rejects mixed productId and variantId references with a clear error", async () => {
    const clients = makeConnectedClients();
    checkoutMocks.createUserClient.mockResolvedValue(clients.userClient);
    const body = makeBody();

    const response = await request({
      ...body,
      items: [{ productId: "pr_loom27", variantId, quantity: 1 }],
    });

    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain("exactamente uno: productId o variantId");
    expect(clients.placeOrderArgs).toHaveLength(0);
  });

  it("does not accept client price or stock fields", async () => {
    const clients = makeConnectedClients();
    checkoutMocks.createUserClient.mockResolvedValue(clients.userClient);
    const body = makeBody();

    const response = await request({
      ...body,
      items: [{ variantId, quantity: 1, unitPrice: 0.01, stock: 999 }],
    });

    expect(response.status).toBe(400);
    expect(clients.placeOrderArgs).toHaveLength(0);
  });

  it.each(["declined", "insufficient_funds", "processing", "temporary_error"])("rejects client-selected payment result %s", async (method) => {
    const clients = makeConnectedClients();
    checkoutMocks.createUserClient.mockResolvedValue(clients.userClient);

    const response = await request(makeBody({ paymentMethod: method as CheckoutBody["paymentMethod"] }));

    expect(response.status).toBe(400);
    expect(clients.placeOrderArgs).toHaveLength(0);
    expect(clients.paymentArgs).toHaveLength(0);
  });

  it("replays the same order and payment event without creating a second order", async () => {
    const clients = makeConnectedClients();
    checkoutMocks.createUserClient.mockResolvedValue(clients.userClient);
    const body = makeBody();

    const first = await request(body);
    const retry = await request(body);

    expect(first.status).toBe(201);
    expect(retry.status).toBe(200);
    expect(clients.getOrderCreateCount()).toBe(1);
    expect(clients.getCartCreateCount()).toBe(1);
    expect(clients.paymentArgs).toHaveLength(2);
    expect(clients.paymentArgs[1].p_idempotency_key).toBe(clients.paymentArgs[0].p_idempotency_key);
  });

  it("rejects a changed item/address payload under the existing order key", async () => {
    const clients = makeConnectedClients({ rejectSecondPlace: true });
    checkoutMocks.createUserClient.mockResolvedValue(clients.userClient);
    const body = makeBody();

    const first = await request(body);
    const changed = await request({ ...body, customer: { ...body.customer, address: "Avenida de Otro Lugar, 42" } });

    expect(first.status).toBe(201);
    expect(changed.status).toBe(409);
    expect((await changed.json()).error).toContain("otros artículos o una dirección distinta");
    expect(clients.getOrderCreateCount()).toBe(1);
    expect(clients.getCartCreateCount()).toBe(1);
    expect(clients.paymentArgs).toHaveLength(1);
  });

  it("recovers when order creation commits but payment resolution temporarily fails", async () => {
    const clients = makeConnectedClients({
      paymentResults: [
        { data: null, error: { code: "FETCH_ERROR", message: "connection interrupted" } },
        { data: "paid", error: null },
      ],
    });
    checkoutMocks.createUserClient.mockResolvedValue(clients.userClient);
    const body = makeBody();

    const failedAttempt = await request(body);
    const retry = await request(body);

    expect(failedAttempt.status).toBe(503);
    expect(retry.status).toBe(200);
    expect((await retry.json()).orderStatus).toBe("paid");
    expect(clients.getOrderCreateCount()).toBe(1);
    expect(clients.getCartCreateCount()).toBe(1);
    expect(clients.paymentArgs[1].p_idempotency_key).toBe(clients.paymentArgs[0].p_idempotency_key);
  });

  it("keeps a transient server payment response pending and resolves the same order on retry", async () => {
    const clients = makeConnectedClients({ paymentResults: [
      { data: "pending", error: null },
      { data: "pending", error: null },
      { data: "paid", error: null },
    ] });
    checkoutMocks.createUserClient.mockResolvedValue(clients.userClient);
    const body = makeBody();

    const processing = await request(body);
    const secondPending = await request(body);
    const approved = await request(body);

    expect(processing.status).toBe(503);
    expect((await processing.json()).error).toContain("sigue procesándose");
    expect(secondPending.status).toBe(503);
    expect(approved.status).toBe(200);
    expect((await approved.json()).orderStatus).toBe("paid");
    expect(clients.getOrderCreateCount()).toBe(1);
    expect(new Set(clients.paymentArgs.map((args) => args.p_idempotency_key)).size).toBe(1);
  });

  it("settles the demo order using only the authenticated customer RPC", async () => {
    const clients = makeConnectedClients();
    checkoutMocks.createUserClient.mockResolvedValue(clients.userClient);

    const response = await request(makeBody());
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.orderStatus).toBe("paid");
    expect(clients.getOrderCreateCount()).toBe(1);
    expect(clients.paymentArgs).toHaveLength(1);
    expect(clients.paymentArgs[0]).toHaveProperty("p_order_id", clients.orderId);
  });
});

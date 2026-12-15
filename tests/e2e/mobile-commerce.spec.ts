import { expect, test } from "@playwright/test";
import { demoProducts } from "../../lib/catalog";

const product = demoProducts[0]!;
const routes = ["/", "/catalogo", "/categorias", "/marcas", "/campanas", "/favoritos", "/comparar",
  "/configurador", "/carrito", "/checkout", "/acceso", "/mi-cuenta", "/empresas", "/soporte",
  "/backoffice", "/backoffice/crm/pedidos", `/producto/${product.slug}`];

test("navegación móvil accesible y páginas sin desbordamiento", async ({ page }) => {
  test.setTimeout(600_000);
  const errors: string[] = [];
  const overflows: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    for (const route of routes) {
      const response = await page.goto(route, { waitUntil: "domcontentloaded" });
      expect(response?.status(), `${width}px ${route}`).toBeLessThan(400);
      await expect(page.locator("main h1:visible"), route).toHaveCount(1);
      const actualWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      if (actualWidth > width) overflows.push(`${width}px ${route}: ${actualWidth}px`);
    }
  }
  expect(errors).toEqual([]);
  expect(overflows).toEqual([]);
});

test("menú móvil abre, cierra con teclado y navega", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const toggle = page.locator(".mobile-store-menu summary");
  await expect(toggle).toBeVisible();
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("navigation", { name: "Navegación móvil" })).toBeVisible();
  await page.getByRole("navigation", { name: "Navegación móvil" }).getByRole("link", { name: "Catálogo" }).focus();
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(page.getByRole("navigation", { name: "Navegación móvil" })).toBeHidden();
  await toggle.click();
  await page.getByRole("navigation", { name: "Navegación móvil" }).getByRole("link", { name: "Catálogo" }).click();
  await expect(page).toHaveURL(/\/catalogo$/);
  await expect(page.getByRole("navigation", { name: "Navegación móvil" })).toBeHidden();
});

test("compra móvil demo: producto, carrito, confirmación y detalle del cliente", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/producto/${product.slug}`);
  await page.locator(".product-detail-copy").getByRole("button", { name: /añadir al carrito/i }).click();
  await expect(page.locator(".product-detail-copy").getByRole("button", { name: "Añadido" })).toBeVisible();
  await page.goto("/carrito");
  await expect(page.getByRole("heading", { name: product.name })).toBeVisible();
  await page.getByRole("link", { name: /continuar|finalizar|tramitar/i }).click();
  await expect(page.getByRole("button", { name: "Confirmar pedido" })).toBeEnabled();
  await page.getByRole("button", { name: "Confirmar pedido" }).click();
  await expect(page.getByRole("heading", { name: "Tu pedido está confirmado." })).toBeVisible();
  await page.getByRole("link", { name: "Ver mi espacio" }).click();
  await page.getByRole("link", { name: /Ver detalle del pedido/ }).first().click();
  await expect(page.getByRole("heading", { name: "Artículos del pedido" })).toBeVisible();
  await expect(page.getByText(product.name, { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Resumen" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

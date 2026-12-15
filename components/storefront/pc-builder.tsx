"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { AlertTriangle, Check, Cpu, HardDrive, MonitorCog, Save, ShoppingBag, Trash2, Zap } from "lucide-react";
import styles from "./pc-builder.module.css";
import {
  checkBuildCompatibility,
  optionalPcBuilderCategories,
  pcBuilderCategories,
  requiredPcBuilderCategories,
} from "@/lib/pc-builder/compatibility";
import type { PcBuildSelection, PcBuilderCatalog, PcBuilderCategory, PcBuilderComponent } from "@/lib/pc-builder/types";
import { toPcBuilderCartLines } from "@/lib/pc-builder/cart";
import { addBuilderLinesToCart } from "@/components/storefront/store-interactions";
import {
  MAX_SAVED_PC_BUILDS,
  type SavedPcBuild,
} from "@/lib/pc-builder/saved-builds";
import { getStorePreferencesMode, mutateStorePreferences, readStorePreferences, refreshStorePreferences } from "@/lib/storefront/store-preferences";

const categoryTitle: Record<PcBuilderCategory, string> = {
  cpu: "Procesador",
  motherboard: "Placa base",
  memory: "Memoria RAM",
  case: "Caja",
  gpu: "Gráfica",
  psu: "Fuente de alimentación",
  storage: "Almacenamiento",
  cooler: "Refrigeración",
};
const categoryDescription: Record<PcBuilderCategory, string> = {
  cpu: "El punto de partida: socket, memoria admitida y gráficos integrados publicados.",
  motherboard: "Debe compartir socket con el procesador y admitir la memoria elegida.",
  memory: "Comprueba generación, capacidad y número de módulos.",
  case: "Revisa formato de placa y longitud máxima declarada para la gráfica.",
  psu: "Compara la potencia nominal y la certificación cuando aparezca en la ficha.",
  gpu: "Añade una gráfica dedicada y comprueba su longitud frente a la caja.",
  storage: "Amplía el equipo con una unidad de almacenamiento según los datos publicados.",
  cooler: "Añade refrigeración y comprueba el socket declarado.",
};
const categoryIcon: Record<PcBuilderCategory, typeof Cpu> = {
  cpu: Cpu,
  motherboard: MonitorCog,
  memory: HardDrive,
  case: MonitorCog,
  gpu: MonitorCog,
  psu: Zap,
  storage: HardDrive,
  cooler: MonitorCog,
};
const formatter = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 2 });

function emptySelection(): PcBuildSelection {
  return Object.fromEntries(pcBuilderCategories.map((category) => [category, null])) as PcBuildSelection;
}

function componentSpecs(component: PcBuilderComponent) {
  if (component.category === "cpu") return [component.socket && "Socket " + component.socket, component.estimatedPowerW && "TDP publicado " + component.estimatedPowerW + " W", component.integratedGraphics === undefined ? null : component.integratedGraphics ? "gráficos integrados" : "sin gráfica integrada", component.memoryGenerations?.join(" / ")].filter(Boolean).join(" · ");
  if (component.category === "motherboard") return [component.formFactor, component.socket && "Socket " + component.socket, component.memoryGeneration, component.maxMemoryGb && "hasta " + component.maxMemoryGb + " GB"].filter(Boolean).join(" · ") || "Especificaciones técnicas limitadas en la ficha";
  if (component.category === "memory") return [component.capacityGb && component.capacityGb + " GB", component.kitModules && component.kitModules + " módulos", component.generation, component.speedMtPerS && component.speedMtPerS + " MT/s"].filter(Boolean).join(" · ");
  if (component.category === "case") return [component.supportedFormFactors?.join(" / "), component.maxGpuLengthMm && "GPU hasta " + component.maxGpuLengthMm + " mm"].filter(Boolean).join(" · ") || "Formato y espacio interior no publicados";
  if (component.category === "gpu") return [component.lengthMm && component.lengthMm + " mm de longitud", component.estimatedPowerW && "potencia publicada " + component.estimatedPowerW + " W"].filter(Boolean).join(" · ") || "Dimensiones y potencia no publicadas";
  if (component.category === "psu") return [component.capacityW + " W nominales", component.efficiencyLabel ?? "certificación no publicada"].filter(Boolean).join(" · ");
  if (component.category === "storage") return [component.capacityTb + " TB", component.interface].filter(Boolean).join(" · ");
  return component.supportedSockets?.join(" / ") ?? "Sockets compatibles no publicados";
}

function savedBuildDescription(build: SavedPcBuild, components: readonly PcBuilderComponent[]) {
  const byVariant = new Map(components.map((component) => [component.variantId, component]));
  const selected = pcBuilderCategories.flatMap((category) => {
    const variantId = build.selection[category];
    return variantId ? [byVariant.get(variantId)?.name ?? "Variante no disponible"] : [];
  });
  return selected.length ? selected.join(" · ") : "Sin piezas seleccionadas";
}

function savedBuildId() {
  return globalThis.crypto?.randomUUID?.() ?? "saved-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10);
}

export function PcBuilder({ catalog }: { catalog: PcBuilderCatalog }) {
  const router = useRouter();
  const summaryRef = useRef<HTMLElement>(null);
  const [selection, setSelection] = useState<PcBuildSelection>(emptySelection);
  const [savedBuilds, setSavedBuilds] = useState<SavedPcBuild[]>([]);
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<PcBuilderCategory>("cpu");
  const [notice, setNotice] = useState("");
  const [savingBuild, setSavingBuild] = useState(false);
  const [preferencesMode, setPreferencesMode] = useState(getStorePreferencesMode());

  useEffect(() => {
    let firstRead = true;
    const syncSavedBuilds = () => {
      const current = readStorePreferences();
      setSavedBuilds(current.savedBuilds);
      setPreferencesMode(getStorePreferencesMode());
      if (firstRead && current.savedBuilds[0]) {
        setSelection(current.savedBuilds[0].selection);
        setActiveSavedId(current.savedBuilds[0].id);
        const savedResult = checkBuildCompatibility(current.savedBuilds[0].selection, catalog.components);
        setActiveCategory(savedResult.missingCategories[0] ?? pcBuilderCategories[0]);
        setNotice("Se recuperó «" + current.savedBuilds[0].name + "».");
      }
      firstRead = false;
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === null) syncSavedBuilds();
    };
    const preferenceFailed = () => setNotice("No se pudieron sincronizar tus montajes guardados.");
    window.addEventListener("storage", onStorage);
    window.addEventListener("nodria:pc-builds", syncSavedBuilds);
    window.addEventListener("nodria:store-preferences-error", preferenceFailed);
    void refreshStorePreferences().then(syncSavedBuilds).catch(() => {
      setPreferencesMode(getStorePreferencesMode());
      setNotice("No se pudieron sincronizar tus montajes. Comprueba la conexión e inténtalo de nuevo.");
    });
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("nodria:pc-builds", syncSavedBuilds);
      window.removeEventListener("nodria:store-preferences-error", preferenceFailed);
    };
  }, [catalog.components]);

  const componentMap = useMemo(() => new Map(catalog.components.map((component) => [component.variantId, component])), [catalog.components]);
  const selectedComponents = useMemo(() => pcBuilderCategories.flatMap((category) => {
    const variantId = selection[category];
    const component = variantId ? componentMap.get(variantId) : undefined;
    return component && component.category === category ? [component] : [];
  }), [componentMap, selection]);
  const result = useMemo(() => checkBuildCompatibility(selection, catalog.components), [catalog.components, selection]);
  const statusLabel = catalog.source === "error"
    ? "Catálogo no disponible"
    : catalog.source === "demo"
      ? "Catálogo de demostración"
      : catalog.components.length === 0
        ? "Sin piezas validables"
        : result.status === "compatible"
          ? "Reglas satisfechas según catálogo"
          : result.status === "review"
            ? "Revisa la configuración"
            : result.status === "incompatible"
              ? "Hay incompatibilidades"
              : "Configuración incompleta";

  const currentIndex = pcBuilderCategories.indexOf(activeCategory);
  const currentOptions = catalog.components
    .filter((component) => component.category === activeCategory)
    .sort((left, right) => left.priceEur - right.priceEur || left.name.localeCompare(right.name, "es"));
  const selectedVariantId = selection[activeCategory] ?? "";
  const completedRequired = requiredPcBuilderCategories.length - result.missingCategories.length;
  const progressPercent = Math.round((completedRequired / requiredPcBuilderCategories.length) * 100);
  const isOptional = optionalPcBuilderCategories.includes(activeCategory);
  const isLastCategory = currentIndex === pcBuilderCategories.length - 1;
  const selectedVariantAvailable = currentOptions.some((component) => component.variantId === selectedVariantId);
  const canAdvance = isOptional || selectedVariantAvailable;

  function select(category: PcBuilderCategory, variantId: string) {
    setSelection((current) => ({ ...current, [category]: variantId || null }));
    setActiveSavedId(null);
    setNotice("");
  }

  function goToSummary() {
    summaryRef.current?.scrollIntoView({ block: "start" });
    summaryRef.current?.focus({ preventScroll: true });
  }

  function advanceCategory() {
    if (isLastCategory) {
      goToSummary();
      return;
    }
    setActiveCategory(pcBuilderCategories[currentIndex + 1]);
  }

  function skipOptionalCategory() {
    setSelection((current) => ({ ...current, [activeCategory]: null }));
    setActiveSavedId(null);
    setNotice(categoryTitle[activeCategory] + " omitida. Puedes añadirla más adelante.");
    advanceCategory();
  }

  async function saveBuild() {
    if (selectedComponents.length === 0) return;
    setSavingBuild(true);
    try {
      const existing = readStorePreferences().savedBuilds;
      const name = activeSavedId
        ? existing.find((build) => build.id === activeSavedId)?.name ?? "Configuración " + (existing.length + 1)
        : "Configuración " + (existing.length + 1);
      const build: SavedPcBuild = {
        id: activeSavedId ?? savedBuildId(),
        name,
        savedAt: new Date().toISOString(),
        selection,
      };
      const next = await mutateStorePreferences({ operation: "build.upsert", build });
      setSavedBuilds(next.savedBuilds);
      setPreferencesMode(getStorePreferencesMode());
      setActiveSavedId(build.id);
      setNotice("«" + build.name + "» se guardó " + (getStorePreferencesMode() === "shared" ? "en tu cuenta y está disponible en tus dispositivos." : "en este navegador."));
    } catch {
      setNotice("No se pudo guardar la configuración. Comprueba la conexión e inténtalo de nuevo.");
    } finally {
      setSavingBuild(false);
    }
  }

  function restoreBuild(build: SavedPcBuild) {
    setSelection(build.selection);
    setActiveSavedId(build.id);
    const restoredResult = checkBuildCompatibility(build.selection, catalog.components);
    setActiveCategory(restoredResult.missingCategories[0] ?? pcBuilderCategories[0]);
    setNotice("Se recuperó «" + build.name + "». Las referencias que ya no aparezcan requieren revisión.");
  }

  async function deleteBuild(id: string) {
    try {
      const next = await mutateStorePreferences({ operation: "build.remove", id });
      setSavedBuilds(next.savedBuilds);
      if (activeSavedId === id) setActiveSavedId(null);
      setNotice("Configuración guardada eliminada.");
    } catch {
      setNotice("No se pudo eliminar la configuración. Comprueba la conexión e inténtalo de nuevo.");
    }
  }

  function resetSelection() {
    setSelection(emptySelection());
    setActiveCategory(pcBuilderCategories[0]);
    setActiveSavedId(null);
    setNotice("Selección vaciada. Tus configuraciones guardadas siguen disponibles.");
  }

  const categoryRestriction = catalog.source === "demo"
    ? "Modelos y precios del catálogo NODRIA. El stock se simula para esta experiencia académica."
    : catalog.source === "error"
      ? catalog.message
      : catalog.components.length === 0
        ? "El catálogo NODRIA no tiene piezas publicadas para configurar."
        : "Elige componentes de la tienda NODRIA. La revisión señala los datos técnicos que cada ficha no publica.";

  const buildComplete = requiredPcBuilderCategories.every((category) => selectedComponents.some((component) => component.category === category));
  const hasCompatibilityErrors = result.issues.some((issue) => issue.severity === "error");
  const hasOutOfStockComponents = selectedComponents.some((component) => component.stock !== undefined && component.stock <= 0);
  const canAddToCart = buildComplete && !hasCompatibilityErrors && !hasOutOfStockComponents && selectedComponents.length > 0;

  async function addBuildToCart() {
    if (!canAddToCart) return;
    try {
      await addBuilderLinesToCart(toPcBuilderCartLines(selectedComponents));
      setNotice("Montaje añadido al carrito. El stock se validará al confirmar el pedido.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "No se pudo guardar el montaje en el carrito.");
    }
  }

  return (
    <main className="builder-page">
      <section className="builder-banner">
        <div className="builder-banner-inner">
          <p className="eyebrow">NODRIA LAB · CONFIGURADOR</p>
          <h1>Construye con criterio.</h1>
          <p>Elige componentes, revisa la compatibilidad y añade el montaje completo al carrito para terminar tu pedido en NODRIA.</p>
        </div>
      </section>

      <div className={"builder-workspace " + styles.workspace}>
        <section className={styles.builder} aria-label="Configurador de PC">
          {catalog.source === "error" ? (
            <div className={styles.catalogState + " " + styles.catalogError} role="alert">
              <AlertTriangle size={19} />
              <div><strong>No se pudo cargar el catálogo</strong><p>{catalog.message}</p></div>
              <button className="text-button" type="button" onClick={() => router.refresh()}>Volver a intentar</button>
            </div>
          ) : (
            <>
              <div className={styles.catalogState + (catalog.components.length === 0 ? " " + styles.catalogEmpty : "")} role="status">
                {catalog.components.length === 0 ? <AlertTriangle size={19} /> : <Check size={19} />}
                <p>{categoryRestriction}</p>
              </div>
              {catalog.source === "supabase" && catalog.omittedVariants > 0 && (
                <p className={styles.omittedNote}>{catalog.omittedVariants} variantes se omitieron porque no tienen todos los datos estructurados que necesita el configurador.</p>
              )}

              <div className={styles.progressBlock}>
                <div className={styles.progressText}>
                  <span>Montaje esencial</span>
                  <strong>{completedRequired} de {requiredPcBuilderCategories.length} piezas base</strong>
                </div>
                <div
                  className={styles.progressTrack}
                  role="progressbar"
                  aria-label="Progreso de piezas esenciales"
                  aria-valuemin={0}
                  aria-valuemax={requiredPcBuilderCategories.length}
                  aria-valuenow={completedRequired}
                >
                  <span style={{ width: progressPercent + "%" }} />
                </div>
              </div>

              <nav className={styles.stepNav} aria-label="Pasos del configurador">
                <ol>
                  {pcBuilderCategories.map((category, index) => {
                    const Icon = categoryIcon[category];
                    const isSelected = Boolean(selection[category] && componentMap.get(selection[category] ?? "")?.category === category);
                    return (
                      <li key={category}>
                        <button
                          type="button"
                          className={styles.stepButton + (activeCategory === category ? " " + styles.stepCurrent : "") + (isSelected ? " " + styles.stepDone : "")}
                          onClick={() => setActiveCategory(category)}
                          aria-current={activeCategory === category ? "step" : undefined}
                          aria-label={(index + 1) + ". " + categoryTitle[category] + (optionalPcBuilderCategories.includes(category) ? ", opcional" : "") + (isSelected ? ", seleccionada" : "")}
                        >
                          <span className={styles.stepIcon}>{isSelected ? <Check size={15} /> : <Icon size={15} />}</span>
                          <span className={styles.stepText}>
                            <strong>{categoryTitle[category]}</strong>
                            <small>{optionalPcBuilderCategories.includes(category) ? "Ampliación" : "Esencial"}</small>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </nav>

              <section className={styles.stepPanel} aria-labelledby="builder-step-title">
                <header className={styles.stepHeader}>
                  <div className={styles.stepHeading}>
                    <p className={styles.kicker}>{String(currentIndex + 1).padStart(2, "0")} / {String(pcBuilderCategories.length).padStart(2, "0")} · {isOptional ? "AMPLIACIÓN OPCIONAL" : "PIEZA ESENCIAL"}</p>
                    <h2 id="builder-step-title">{categoryTitle[activeCategory]}</h2>
                    <p>{categoryDescription[activeCategory]}</p>
                  </div>
                  <span className={styles.optionCount}>{currentOptions.length} {currentOptions.length === 1 ? "referencia" : "referencias"}</span>
                </header>

                {currentOptions.length === 0 ? (
                  <div className={styles.noOptions} role="status">
                    <span className={styles.noOptionsMark}><AlertTriangle size={18} /></span>
                    <div>
                      <strong>{isOptional ? "No hay opciones publicadas" : "Esta pieza no está disponible"}</strong>
                      <p>{isOptional
                        ? "Puedes continuar sin añadirla. No hay una referencia con datos suficientes para esta categoría."
                        : "No encontramos productos con datos suficientes para revisar esta categoría. Prueba con otra pieza."}</p>
                    </div>
                  </div>
                ) : (
                  <fieldset className={styles.options}>
                    <legend className="sr-only">Elige una referencia de {categoryTitle[activeCategory]}</legend>
                    {currentOptions.map((component) => {
                      const isOutOfStock = component.stock !== undefined && component.stock <= 0;
                      return (
                        <label
                          className={styles.optionCard + (selectedVariantId === component.variantId ? " " + styles.optionSelected : "") + (isOutOfStock ? " " + styles.optionOutOfStock : "")}
                          key={component.variantId}
                        >
                          <input
                            type="radio"
                            name={"pc-builder-" + activeCategory}
                            value={component.variantId}
                            checked={selectedVariantId === component.variantId}
                            onChange={() => select(activeCategory, component.variantId)}
                            disabled={isOutOfStock}
                          />
                          {component.imageUrl && <Image className={styles.optionImage} src={component.imageUrl} alt={component.name} width={72} height={72} unoptimized />}
                          <span className={styles.optionContent}>
                            <span className={styles.optionTopline}>
                              <span className={styles.optionName}>
                                {component.name}
                                {isOutOfStock && <span className={styles.outOfStockBadge}>Agotado</span>}
                              </span>
                              <strong>{formatter.format(component.priceEur)}</strong>
                            </span>
                            {component.variantTitle !== "Estándar" && <span className={styles.variantTitle}>{component.variantTitle}</span>}
                            <span className={styles.optionSpecs}>{componentSpecs(component)}</span>
                            <span className={styles.optionBrand}>{component.manufacturer}{component.modelNumber ? " · Modelo " + component.modelNumber : ""}</span>
                          </span>
                          <span className={styles.optionCheck} aria-hidden="true"><Check size={14} /></span>
                        </label>
                      );
                    })}
                  </fieldset>
                )}

                {selectedVariantId && !currentOptions.some((component) => component.variantId === selectedVariantId) && (
                  <div className={styles.staleSelection} role="alert">
                    <AlertTriangle size={17} />
                    <p>La referencia guardada ya no aparece en el catálogo. Elige otra para revisar el montaje.</p>
                  </div>
                )}

                <footer className={styles.stepFooter}>
                  <button
                    className={styles.backButton}
                    type="button"
                    onClick={() => setActiveCategory(pcBuilderCategories[currentIndex - 1])}
                    disabled={currentIndex === 0}
                  >
                    Anterior
                  </button>
                  <div className={styles.stepFooterActions}>
                    {isOptional && (
                      <button className={styles.skipButton} type="button" onClick={skipOptionalCategory}>
                        {selectedVariantId ? "Omitir pieza" : "Continuar sin añadir"}
                      </button>
                    )}
                    <button className={styles.continueButton} type="button" onClick={advanceCategory} disabled={!canAdvance}>
                      {isLastCategory ? "Revisar montaje" : "Siguiente pieza"} <span aria-hidden="true">→</span>
                    </button>
                  </div>
                </footer>
              </section>
            </>
          )}
        </section>

        <aside className={styles.summary} ref={summaryRef} tabIndex={-1} aria-labelledby="builder-summary-title">
          <div className={styles.summaryHeader}>
            <p className={styles.kicker}>BANCO DE MONTAJE</p>
            <h2 id="builder-summary-title">Tu configuración</h2>
            <div className={styles.compatibilityState + (result.status === "compatible" ? " " + styles.stateReady : "")} role="status">
              {result.status === "compatible" ? <Check size={15} /> : <AlertTriangle size={15} />}
              <span>{statusLabel}</span>
            </div>
          </div>

          <div className={styles.summaryStats}>
            <div><span>Piezas elegidas</span><strong>{selectedComponents.length}<small> / {pcBuilderCategories.length}</small></strong></div>
            <div><span>Consumo del montaje</span><strong>{result.estimatedDrawW === null ? "No verificado" : "≈ " + result.estimatedDrawW + " W"}</strong></div>
            <div><span>Fuente sugerida</span><strong>{result.recommendedPsuW === null ? "No calculable" : "≥ " + result.recommendedPsuW + " W"}</strong></div>
          </div>

          <div className={styles.selectedList}>
            <div className={styles.selectedHeader}>
              <h3>Selección actual</h3>
              <span>{selectedComponents.length}</span>
            </div>
            {selectedComponents.length === 0 ? (
              <p className={styles.selectedEmpty}>Empieza por elegir un procesador. Iremos completando el montaje aquí.</p>
            ) : (
              <ul>
                {selectedComponents.map((component) => (
                  <li key={component.category}>
                    <div>
                      <span>{categoryTitle[component.category]}</span>
                      <strong>{component.name}</strong>
                      {component.modelNumber && <span className={styles.referenceLink}>Modelo {component.modelNumber}</span>}
                    </div>
                    <button type="button" onClick={() => setActiveCategory(component.category)} aria-label={"Editar " + categoryTitle[component.category]}>
                      {formatter.format(component.priceEur)}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className={styles.total}>
            <span>Subtotal del montaje</span>
            <strong>{formatter.format(result.totalPriceEur)}</strong>
          </div>

          {result.issues.length > 0 && (
            <ul className={styles.issues} aria-label="Revisiones de compatibilidad">
              {result.issues.map((issue) => (
                <li className={issue.severity === "error" ? styles.issueError : styles.issueWarning} key={issue.code}>
                  <AlertTriangle size={15} /><span>{issue.message}</span>
                </li>
              ))}
            </ul>
          )}

          <details className={styles.limits}>
            <summary>Qué comprueba esta revisión</summary>
            <p>{result.estimateNote}</p>
            <p>La revisión cubre solo socket, memoria, formato de placa, espacio de GPU y sockets publicados. No incluye BIOS/QVL, conectores de energía ni todos los espacios físicos. Una regla satisfecha no certifica el montaje.</p>
          </details>

          <div className={styles.cartRestriction} id="builder-cart-restriction">
            <ShoppingBag size={16} />
            <p>El pago se aprobará automáticamente en esta demostración. No hay cargo ni envío real. El stock se comprueba al confirmar el pedido.</p>
          </div>
          <div className={styles.actions}>
            <button className={styles.saveButton} onClick={addBuildToCart} type="button" disabled={!canAddToCart}>
              <ShoppingBag size={15} /> Añadir montaje al carrito
            </button>
            <button className={styles.saveButton} onClick={() => void saveBuild()} type="button" disabled={selectedComponents.length === 0 || savingBuild}>
              <Save size={15} /> {savingBuild ? "Guardando…" : "Guardar montaje"}
            </button>
            <button className={styles.resetButton} onClick={resetSelection} type="button">Empezar de nuevo</button>
          </div>

          <section className={styles.saved} aria-label={preferencesMode === "shared" ? "Montajes guardados en tu cuenta" : "Montajes guardados en este navegador"}>
            <div className={styles.savedHeader}>
              <h3>Montajes guardados</h3>
              <small>{savedBuilds.length}/{MAX_SAVED_PC_BUILDS}</small>
            </div>
            {savedBuilds.length === 0 ? (
              <p className={styles.savedEmpty}>{preferencesMode === "shared" ? "Tus montajes guardados en la cuenta aparecerán aquí." : "Los montajes de invitado quedan en este navegador hasta que inicies sesión."}</p>
            ) : savedBuilds.map((build) => (
              <article className={styles.savedItem + (activeSavedId === build.id ? " " + styles.savedActive : "")} key={build.id}>
                <button type="button" onClick={() => restoreBuild(build)} aria-current={activeSavedId === build.id ? "true" : undefined}>
                  <strong>{build.name}</strong><span>{savedBuildDescription(build, catalog.components)}</span>
                </button>
                <button className={styles.savedDelete} type="button" disabled={savingBuild} aria-label={"Eliminar " + build.name} onClick={() => void deleteBuild(build.id)}><Trash2 size={16} /></button>
              </article>
            ))}
          </section>
          {notice && <p className={styles.notice} role="status">{notice}</p>}
        </aside>
      </div>
    </main>
  );
}

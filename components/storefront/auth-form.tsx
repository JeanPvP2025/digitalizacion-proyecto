"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Check, KeyRound, LoaderCircle, LockKeyhole, Mail, ShieldCheck, UserRound } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { getRoleLandingPath, getSafeRedirectPath } from "@/lib/supabase/redirects";
import { getAuthFeedback, getCallbackFeedback } from "@/app/auth/callback/feedback";
import { BrandMark } from "@/components/storefront/brand-mark";
import styles from "./auth-form.module.css";

type Mode = "signin" | "signup" | "update";

type AuthFormProps = {
  demoMode: boolean;
  redirectTo: string;
  preserveRequestedDestination: boolean;
  initialMode: Mode;
  initialError?: string;
  initialMessage?: string;
};

export function AuthForm({ demoMode, redirectTo, preserveRequestedDestination, initialMode, initialError, initialMessage }: AuthFormProps) {
  const isPortable = process.env.NEXT_PUBLIC_PORTABLE_EDITION === "true";
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(initialMessage ?? "");
  const [error, setError] = useState(() => searchParams.get("error") === "callback"
    ? getCallbackFeedback(searchParams.get("motivo")) : initialError ?? "");
  const [email, setEmail] = useState("");
  const [pause, setPause] = useState(false);
  const pending = useRef(false);
  const paused = pause;

  useEffect(() => {
    if (!pause) return;
    // A UI pause limits repeated sign-in attempts; it does not predict the provider's quota reset.
    const timer = window.setTimeout(() => setPause(false), 60_000);
    return () => window.clearTimeout(timer);
  }, [pause]);

  function changeMode(next: Mode) {
    if (pending.current) return;
    setMode(next);
    setError("");
    setMessage("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || paused || demoMode) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setMessage("");

    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");

    try {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) throw new Error("Auth unavailable");

      if (mode === "signin") {
        const { data: signInData, error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
        let destination = redirectTo;
        if (!preserveRequestedDestination && signInData.user) {
          const { data: grants, error: grantsError } = await supabase
            .from("user_role_grants")
            .select("role")
            .eq("user_id", signInData.user.id);
          if (!grantsError) destination = getRoleLandingPath((grants ?? []).map((grant: { role: string }) => grant.role));
        }
        router.replace(getSafeRedirectPath(destination));
        return;
      }

      if (mode === "signup") {
        const name = String(data.get("fullName") ?? "").trim();
        const bootstrapCode = isPortable ? String(data.get("bootstrapCode") ?? "").trim() : "";
        const { data: result, error: authError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: name, ...(bootstrapCode ? { bootstrap_code: bootstrapCode } : {}) },
            emailRedirectTo: new URL(`/auth/callback?next=${encodeURIComponent(redirectTo)}`, window.location.origin).toString(),
          },
        });
        if (authError) throw authError;

        if (result.session) {
          router.replace(getSafeRedirectPath(bootstrapCode ? "/backoffice" : redirectTo));
        } else if (result.user) {
          setMessage("Si este correo no estaba registrado, recibirás un mensaje de confirmación para activar tu cuenta. Si ya tenías cuenta, puedes iniciar sesión o recuperar tu contraseña.");
        } else {
          setError("No se pudo activar la cuenta automáticamente. Contacta con la administración para habilitar el acceso.");
        }
        return;
      }

      const { error: authError } = await supabase.auth.updateUser({ password });
      if (authError) throw authError;
      router.replace("/mi-cuenta");
    } catch (cause) {
      const feedback = getAuthFeedback(cause);
      setError(feedback.message);
      if (feedback.pause) setPause(true);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const title = mode === "signin"
    ? "Qué bueno verte."
    : mode === "signup"
      ? "Empieza con buen pie."
      : "Elige una contraseña nueva.";

  return (
    <main className={styles.page}>
      <div className={styles.frame}>
        <aside className={styles.story} aria-label="Tu espacio NODRIA">
          <div className={styles.storyTop}>
            <BrandMark />
            <span className={styles.storyIndex}>CUENTA PERSONAL <b>·</b> 01</span>
          </div>
          <div className={styles.storyCopy}>
            <p className={styles.kicker}><i /> TECNOLOGÍA, A TU MANERA</p>
            <h2>Todo lo tuyo.<br /><em>En su sitio.</em></h2>
            <p className={styles.storyDescription}>Pedidos, equipos guardados y soporte, reunidos en un espacio pensado para seguirte el ritmo.</p>
          </div>
          <div className={styles.visual} aria-hidden="true">
            <div className={styles.visualGrid} />
            <div className={styles.visualOrbit} />
            <div className={styles.visualHalo} />
            <div className={styles.deviceFrame}>
              <div className={styles.deviceScreen}>
                <span className={styles.deviceLine} />
                <span className={styles.deviceLineShort} />
                <span className={styles.devicePulse} />
              </div>
              <span className={styles.deviceBase} />
            </div>
            <div className={styles.visualTag}><span>ESPACIO NODRIA</span><b>01 / 03</b></div>
          </div>
          <div className={styles.storyFoot}>
            <span><Check size={14} /> Seguimiento de pedidos</span>
            <span><Check size={14} /> Configuraciones guardadas</span>
          </div>
        </aside>

        <section className={styles.formPanel} aria-labelledby="auth-title">
          <div className={styles.formTopline}>
            <span><ShieldCheck size={15} /> ACCESO A TU CUENTA</span>
            <Link href="/">Volver a la tienda <ArrowRight size={13} /></Link>
          </div>
          <div className={styles.formHeading}>
            <p className={styles.mobileKicker}>NODRIA · TU ESPACIO</p>
            <h1 id="auth-title">{title}</h1>
            <p>{mode === "signin"
              ? "Continúa donde lo dejaste."
                : mode === "signup"
                  ? isPortable
                    ? "Crea tu cuenta local y reúne aquí tus pedidos y equipos. La contraseña se guarda en el servidor de esta instalación."
                    : "Crea tu cuenta y reúne aquí tus pedidos y equipos. El servicio puede solicitar confirmación por correo."
                : "Elige una contraseña nueva para tu cuenta."}</p>
          </div>

          {demoMode ? (
            <div className={styles.demoNotice} role="status">
              <div className={styles.demoIcon}><LockKeyhole size={19} /></div>
              <strong>El acceso no está disponible en esta demo</strong>
              <p>Ahora mismo no hay cuentas activas para iniciar sesión. No introduzcas contraseñas; puedes explorar el catálogo y los flujos ficticios.</p>
              <Link className={`button button--dark ${styles.submit}`} href="/catalogo">Explorar catálogo <ArrowRight size={15} /></Link>
            </div>
          ) : (
            <>
              {(mode === "signin" || mode === "signup") && (
                <div className={styles.switcher} role="group" aria-label="Elige cómo acceder">
                  <button disabled={busy} aria-pressed={mode === "signin"} className={mode === "signin" ? styles.selected : ""} onClick={() => changeMode("signin")} type="button">Iniciar sesión</button>
                  <button disabled={busy} aria-pressed={mode === "signup"} className={mode === "signup" ? styles.selected : ""} onClick={() => changeMode("signup")} type="button">Crear cuenta</button>
                </div>
              )}
              <form className={styles.form} onSubmit={submit} aria-busy={busy}>
                {mode === "signup" && <div className={styles.field}><label htmlFor="auth-name">Nombre completo</label><div className={styles.inputWrap}><UserRound aria-hidden="true" size={17} /><input id="auth-name" name="fullName" autoComplete="name" maxLength={120} minLength={2} placeholder="Cómo te llamas" required /></div></div>}
                {mode === "signup" && isPortable && <div className={styles.field}><label htmlFor="auth-bootstrap-code">Código de instalación <span>(primer administrador)</span></label><div className={styles.inputWrap}><KeyRound aria-hidden="true" size={17} /><input id="auth-bootstrap-code" name="bootstrapCode" type="password" autoComplete="off" maxLength={256} placeholder="Solo lo necesita quien administra" /></div><small>El código se muestra en el equipo servidor durante la configuración inicial.</small></div>}
                {mode !== "update" && <div className={styles.field}><label htmlFor="auth-email">Correo electrónico</label><div className={styles.inputWrap}><Mail aria-hidden="true" size={17} /><input id="auth-email" name="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} placeholder="nombre@correo.com" required /></div></div>}
                <div className={styles.field}><label htmlFor="auth-password">{mode === "update" ? "Nueva contraseña" : "Contraseña"}</label><div className={styles.inputWrap}><KeyRound aria-hidden="true" size={17} /><input id="auth-password" name="password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={mode === "signin" ? undefined : 8} maxLength={mode === "signin" ? undefined : 72} placeholder={mode === "signin" ? "Tu contraseña" : "Mínimo 8 caracteres"} required /></div>{mode !== "signin" && <small>Usa al menos 8 caracteres.</small>}</div>
                {error && <p className={styles.messageError} role="alert">{error}</p>}
                {message && <p className={styles.messageSuccess} role="status">{message}</p>}
                {paused && <p id="auth-pause" className={styles.privacy} role="status">Espera un minuto antes de volver a intentarlo. El límite del servicio puede durar más.</p>}
                <button className={`button button--dark ${styles.submit}`} disabled={busy || paused} aria-describedby={paused ? "auth-pause" : undefined} type="submit">
                  {busy ? <LoaderCircle size={16} className={styles.spinner} /> : <LockKeyhole size={16} />}
                  {busy ? "Un momento…" : mode === "signin" ? "Iniciar sesión" : mode === "signup" ? "Crear mi cuenta" : "Guardar contraseña"}
                  <ArrowRight size={15} />
                </button>
              </form>
              <div className={styles.formLinks}>
                {mode === "signin" && <p className={styles.privacy}>{isPortable
                  ? "Si no recuerdas la contraseña, la persona operadora del servidor puede restablecerla desde la herramienta local. La operación se audita y revoca tus sesiones; no envíes la nueva contraseña por correo o mensajería."
                  : "Si olvidas tu contraseña, contacta con la administración de la demo. Esta web no envía correos de recuperación."}</p>}
                {mode === "update" && <button disabled={busy} type="button" onClick={() => changeMode("signin")}>Volver a iniciar sesión</button>}
                <span>{mode === "signup" ? "¿Ya tienes una cuenta?" : mode === "signin" ? "¿Primera vez aquí?" : ""} {(mode === "signin" || mode === "signup") && <button disabled={busy} type="button" onClick={() => changeMode(mode === "signin" ? "signup" : "signin")}>{mode === "signin" ? "Crea tu cuenta" : "Inicia sesión"}</button>}</span>
              </div>
              <p className={styles.privacy}><LockKeyhole size={13} /> Solo tú y el personal autorizado podéis consultar la información de tu cuenta.</p>
            </>
          )}
        </section>
      </div>
    </main>
  );
}

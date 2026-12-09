import {
  ArrowLeft,
  CheckCircle2,
  Download,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Link } from "raviger";

import { Button } from "@/components/ui/button";

const APK_PUBLIC_PATH = "/downloads/sigmed-app-movil.apk";
const APK_FILENAME = "SIGMED-App-Movil.apk";

const INSTALL_STEPS = [
  {
    number: "1",
    title: "Descarga el archivo APK",
    description:
      "Presiona el botón «Descargar APK» o escanea el código QR desde tu teléfono Android.",
  },
  {
    number: "2",
    title: "Autoriza la instalación",
    description:
      "Si el sistema lo solicita, habilita «Permitir desde esta fuente» en los ajustes de seguridad.",
  },
  {
    number: "3",
    title: "Inicia sesión en SIGMED",
    description:
      "Abre SIGMED APP MÓVIL e ingresa con tus credenciales habituales del sistema.",
  },
];

export function MobileAppDownloadPage() {
  const apkFullUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${APK_PUBLIC_PATH}`
      : APK_PUBLIC_PATH;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top institutional bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/images/logo-spns.png"
              alt="SIGMED Táchira"
              className="h-9 w-auto shrink-0 object-contain"
            />
            <div className="hidden sm:block h-6 w-px bg-slate-200" />
            <span className="hidden sm:inline-flex items-center rounded-full bg-[#00a3ff]/10 px-3 py-1 text-xs font-semibold text-[#008fe6]">
              SIGMED APP MÓVIL
            </span>
          </div>

          <Button asChild variant="outline" size="sm" className="shrink-0">
            <Link href="/login">
              <ArrowLeft className="size-4" />
              <span>Volver al inicio</span>
            </Link>
          </Button>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
        <div className="w-full max-w-5xl grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
          {/* Primary download panel */}
          <section className="lg:col-span-7 rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-[0_14px_45px_-12px_rgba(3,37,76,0.12)] flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="flex items-center gap-4">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-[#00a3ff]/20 bg-gradient-to-br from-[#00a3ff]/10 via-white to-[#03254c]/5 p-2.5 shadow-xs">
                  <img
                    src="/images/LogoRAG.png"
                    alt="Logo SIGMED App Móvil"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-[#03254c] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-white">
                    <Smartphone className="size-3.5 text-[#00a3ff]" />
                    <span>ANDROID · APK OFICIAL</span>
                  </div>
                  <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                    SIGMED APP MÓVIL
                  </h1>
                  <p className="text-sm text-slate-500">
                    Sistema Público Nacional de Salud · Estado Táchira
                  </p>
                </div>
              </div>

              <p className="text-sm sm:text-base leading-relaxed text-slate-600">
                Descarga la aplicación móvil oficial para acceder de forma rápida
                y segura a tus consultas, citas médicas y servicios de salud
                desde cualquier teléfono Android.
              </p>

              {/* Spec badges */}
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
                  <CheckCircle2 className="size-3.5 text-[#00a3ff]" />
                  Versión 0.1.0
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
                  <Smartphone className="size-3.5 text-[#00a3ff]" />
                  Android 8.0 o superior
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
                  <ShieldCheck className="size-3.5 text-emerald-600" />
                  Instalación directa · 7.9 MB
                </span>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <Button
                asChild
                size="lg"
                className="w-full sm:w-auto h-12 rounded-xl px-7 text-base font-semibold bg-[#00a3ff] hover:bg-[#008fe6] text-white shadow-sm shadow-[#00a3ff]/30 transition-all"
              >
                <a href={APK_PUBLIC_PATH} download={APK_FILENAME}>
                  <Download className="size-5" />
                  <span>Descargar SIGMED APP MÓVIL (.apk)</span>
                </a>
              </Button>
              <p className="text-xs text-slate-500">
                Archivo oficial firmado para la red del Sistema Público Nacional
                de Salud.
              </p>
            </div>
          </section>

          {/* Installation guide + QR */}
          <aside className="lg:col-span-5 rounded-2xl border border-[#03254c]/15 bg-gradient-to-b from-[#03254c] to-[#05356b] p-6 sm:p-7 text-white shadow-[0_14px_45px_-12px_rgba(3,37,76,0.35)] flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold tracking-tight text-white">
                  ¿Cómo instalar la aplicación?
                </h2>
                <img
                  src="/images/logo-spns-mark.png"
                  alt="Marca SIGMED"
                  className="h-7 w-7 object-contain opacity-90"
                />
              </div>

              <ol className="space-y-4">
                {INSTALL_STEPS.map((step) => (
                  <li key={step.number} className="flex items-start gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#00a3ff] text-xs font-bold text-white shadow-xs">
                      {step.number}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">
                        {step.title}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-200">
                        {step.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div className="rounded-xl bg-white/10 border border-white/15 p-4 flex items-center gap-4">
              <div className="rounded-lg bg-white p-2 shrink-0">
                <QRCodeSVG
                  value={apkFullUrl}
                  size={84}
                  level="M"
                  bgColor="#ffffff"
                  fgColor="#03254c"
                />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">
                  Escanea desde tu teléfono
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-200">
                  Si estás en una computadora, apunta la cámara de tu Android
                  al código QR para descargar el APK directamente.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-white py-4 px-4 sm:px-6">
        <div className="mx-auto flex max-w-5xl flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            SIGMED Táchira · Sistema Público Nacional de Salud
          </span>
          <span>SIGMED APP MÓVIL · Versión Android</span>
        </div>
      </footer>
    </div>
  );
}
export default MobileAppDownloadPage;

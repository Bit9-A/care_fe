import { useMutation } from "@tanstack/react-query";
import dayjs from "dayjs";
import { navigate } from "raviger";
import { useState } from "react";
import { toast } from "sonner";

import CareIcon from "@/CAREUI/icons/CareIcon";

import { Button } from "@/components/ui/button";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";

import CircularProgress from "@/components/Common/CircularProgress";

import { useAuthContext } from "@/hooks/useAuthUser";

import { TokenData } from "@/types/otp/otp";
import { goBack } from "@/Utils/utils";
import careConfig from "@careConfig";
import { REGEXP_ONLY_DIGITS } from "input-otp";

type Mode = "password" | "pin" | "register";

export default function PatientLogin({
  facilityId,
  staffId,
}: {
  facilityId: string;
  staffId: string;
  page?: string;
}) {
  const [mode, setMode] = useState<Mode>("password");
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [cedulaType, setCedulaType] = useState<"V" | "E">("V");
  const [cedulaDigits, setCedulaDigits] = useState("");
  const [phone, setPhone] = useState("+58");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");

  const { patientLogin, patientToken: tokenData } = useAuthContext();

  const targetUrl = `/facility/${facilityId}/appointments/${staffId}/book-appointment`;

  if (
    tokenData &&
    Object.keys(tokenData).length > 0 &&
    dayjs(tokenData.createdAt).isAfter(dayjs().subtract(14, "minutes"))
  ) {
    navigate(targetUrl);
  }

  const completeLogin = (access: string, phoneNumber: string) => {
    const nextToken: TokenData = {
      token: access,
      phoneNumber,
      createdAt: new Date().toISOString(),
    };
    patientLogin(nextToken, targetUrl);
  };

  const { mutate: loginPassword, isPending: passwordPending } = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${careConfig.apiUrl}/api/patient_auth/login/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          body.detail || body.password || "Usuario o contraseña incorrectos",
        );
      }
      return body as { access: string; phone_number?: string; email?: string };
    },
    onSuccess: (res) => {
      completeLogin(res.access, res.phone_number || res.email || identifier);
    },
    onError: (err: Error) => {
      setError(err.message);
      toast.error(err.message);
    },
  });

  const { mutate: loginPin, isPending: pinPending } = useMutation({
    mutationFn: async () => {
      const res = await fetch(
        `${careConfig.apiUrl}/api/patient_auth/kiosk-login/`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cedula: `${cedulaType}-${cedulaDigits}`,
            pin: pin.trim(),
          }),
        },
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          body.detail || body.pin || body.cedula || "Cédula o PIN incorrectos",
        );
      }
      return body as { access: string; phone_number?: string; cedula?: string };
    },
    onSuccess: (res) => {
      completeLogin(
        res.access,
        res.phone_number || res.cedula || `${cedulaType}-${cedulaDigits}`,
      );
    },
    onError: (err: Error) => {
      setError(err.message);
      toast.error(err.message);
    },
  });

  const { mutate: registerAccount, isPending: registerPending } = useMutation({
    mutationFn: async () => {
      const res = await fetch(
        `${careConfig.apiUrl}/api/patient_auth/register-account/`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            phone_number: phone.replace(/[\s-]/g, ""),
            cedula: `${cedulaType}-${cedulaDigits}`,
            password,
            pin: pin.trim(),
          }),
        },
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          body.detail ||
          body.email ||
          body.cedula ||
          body.phone_number ||
          body.password ||
          body.pin ||
          "No se pudo completar el registro";
        throw new Error(Array.isArray(msg) ? msg[0] : msg);
      }
      return body as { access: string; phone_number?: string; email?: string };
    },
    onSuccess: (res) => {
      toast.success("Cuenta creada correctamente");
      completeLogin(res.access, res.phone_number || res.email || email);
    },
    onError: (err: Error) => {
      setError(err.message);
      toast.error(err.message);
    },
  });

  const isLoading = passwordPending || pinPending || registerPending;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (mode === "password") {
      if (!identifier.trim() || !password) {
        setError("Ingresa tu correo o cédula y tu contraseña");
        return;
      }
      loginPassword();
      return;
    }

    if (mode === "pin") {
      if (!/^\d{6,9}$/.test(cedulaDigits)) {
        setError("Ingresa un número de cédula válido (6 a 9 dígitos)");
        return;
      }
      if (pin.length !== 4) {
        setError("Ingresa tu PIN de 4 dígitos");
        return;
      }
      loginPin();
      return;
    }

    if (!email.includes("@")) {
      setError("Ingresa un correo electrónico válido");
      return;
    }
    if (!/^\d{6,9}$/.test(cedulaDigits)) {
      setError("Ingresa un número de cédula válido (6 a 9 dígitos)");
      return;
    }
    if (!/^\+?\d{10,15}$/.test(phone.replace(/[\s-]/g, ""))) {
      setError("Ingresa un número de teléfono válido (ej. +584141234567)");
      return;
    }
    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres");
      return;
    }
    if (password !== confirmPassword) {
      setError("Las contraseñas no coinciden");
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      setError("Configura un PIN numérico de 4 dígitos para el tótem");
      return;
    }
    registerAccount();
  };

  return (
    <div className="container max-w-md mx-auto p-6 md:p-10">
      <Button
        variant="outline"
        className="border border-secondary-400"
        onClick={() => goBack(`/facility/${facilityId}`)}
      >
        <CareIcon icon="l-arrow-left" className="size-4 mr-1" />
        <span className="text-sm underline">Volver</span>
      </Button>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900">
          {mode === "register"
            ? "Crear cuenta de paciente"
            : mode === "pin"
              ? "Ingresar con PIN"
              : "Ingresar para agendar"}
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          {mode === "register"
            ? "Configura tu contraseña y un PIN de 4 dígitos para el tótem."
            : "Accede con tu cuenta de SIGMED."}
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === "password" && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="pub-identifier">Correo electrónico o cédula</Label>
                <input
                  id="pub-identifier"
                  type="text"
                  placeholder="correo@ejemplo.com o V-12345678"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    setError("");
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 h-10 text-sm focus:border-[#00a3ff] focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pub-password">Contraseña</Label>
                <input
                  id="pub-password"
                  type="password"
                  placeholder="Ingresa tu contraseña"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError("");
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 h-10 text-sm focus:border-[#00a3ff] focus:outline-none"
                />
              </div>
            </>
          )}

          {mode === "pin" && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="pub-cedula-pin">Cédula</Label>
                <div className="flex items-center rounded-xl border border-slate-200 px-2 h-10 gap-1 focus-within:border-[#00a3ff]">
                  <select
                    aria-label="Tipo de cédula"
                    value={cedulaType}
                    onChange={(e) => setCedulaType(e.target.value as "V" | "E")}
                    className="bg-transparent text-sm font-semibold text-slate-800 focus:outline-none pr-1 border-r border-slate-200"
                  >
                    <option value="V">V-</option>
                    <option value="E">E-</option>
                  </select>
                  <input
                    id="pub-cedula-pin"
                    type="text"
                    inputMode="numeric"
                    maxLength={9}
                    placeholder="12345678"
                    value={cedulaDigits}
                    onChange={(e) => {
                      setCedulaDigits(
                        e.target.value.replace(/\D/g, "").slice(0, 9),
                      );
                      setError("");
                    }}
                    className="w-full bg-transparent text-sm focus:outline-none pl-1"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="pub-pin">PIN de 4 dígitos</Label>
                <div className="flex justify-center">
                  <InputOTP
                    id="pub-pin"
                    value={pin}
                    maxLength={4}
                    pattern={REGEXP_ONLY_DIGITS}
                    onChange={(v) => {
                      setPin(v);
                      setError("");
                    }}
                  >
                    <InputOTPGroup>
                      {[...Array(4)].map((_, i) => (
                        <InputOTPSlot key={i} index={i} className="size-11" />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                </div>
              </div>
            </>
          )}

          {mode === "register" && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="pub-reg-email">Correo electrónico</Label>
                <input
                  id="pub-reg-email"
                  type="email"
                  placeholder="correo@ejemplo.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError("");
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 h-10 text-sm focus:border-[#00a3ff] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <Label htmlFor="pub-reg-cedula">Cédula</Label>
                  <div className="flex items-center rounded-xl border border-slate-200 px-2 h-10 gap-1 focus-within:border-[#00a3ff]">
                    <select
                      aria-label="Tipo de cédula"
                      value={cedulaType}
                      onChange={(e) =>
                        setCedulaType(e.target.value as "V" | "E")
                      }
                      className="bg-transparent text-sm font-semibold text-slate-800 focus:outline-none pr-1 border-r border-slate-200"
                    >
                      <option value="V">V-</option>
                      <option value="E">E-</option>
                    </select>
                    <input
                      id="pub-reg-cedula"
                      type="text"
                      inputMode="numeric"
                      maxLength={9}
                      placeholder="12345678"
                      value={cedulaDigits}
                      onChange={(e) => {
                        setCedulaDigits(
                          e.target.value.replace(/\D/g, "").slice(0, 9),
                        );
                        setError("");
                      }}
                      className="w-full bg-transparent text-sm focus:outline-none pl-1"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pub-reg-phone">Teléfono</Label>
                  <input
                    id="pub-reg-phone"
                    type="tel"
                    placeholder="+584141234567"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      setError("");
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 h-10 text-sm focus:border-[#00a3ff] focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <Label htmlFor="pub-reg-pw">Contraseña (8+ car.)</Label>
                  <input
                    id="pub-reg-pw"
                    type="password"
                    placeholder="Mín. 8 caracteres"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError("");
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 h-10 text-sm focus:border-[#00a3ff] focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pub-reg-pw2">Confirmar</Label>
                  <input
                    id="pub-reg-pw2"
                    type="password"
                    placeholder="Repite contraseña"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setError("");
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 h-10 text-sm focus:border-[#00a3ff] focus:outline-none"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pub-reg-pin">PIN de 4 dígitos para el Tótem</Label>
                <div className="flex justify-center">
                  <InputOTP
                    id="pub-reg-pin"
                    value={pin}
                    maxLength={4}
                    pattern={REGEXP_ONLY_DIGITS}
                    onChange={(v) => {
                      setPin(v);
                      setError("");
                    }}
                  >
                    <InputOTPGroup>
                      {[...Array(4)].map((_, i) => (
                        <InputOTPSlot key={i} index={i} className="size-10" />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                </div>
              </div>
            </>
          )}

          {error && <p className="text-xs text-red-500">{error}</p>}

          <Button
            type="submit"
            disabled={isLoading}
            className="w-full h-11 rounded-xl bg-[#00a3ff] hover:bg-[#008fe6] text-white font-semibold"
          >
            {isLoading ? (
              <CircularProgress className="text-white" />
            ) : mode === "register" ? (
              "Crear cuenta y continuar"
            ) : (
              "Ingresar"
            )}
          </Button>
        </form>

        <div className="mt-4 flex flex-col items-center gap-1.5 text-center">
          {mode !== "pin" && (
            <button
              type="button"
              onClick={() => {
                setMode("pin");
                setError("");
              }}
              className="text-xs text-[#008fe6] hover:underline"
            >
              Ingresar con PIN de 4 dígitos
            </button>
          )}
          {mode !== "password" && (
            <button
              type="button"
              onClick={() => {
                setMode("password");
                setError("");
              }}
              className="text-xs text-[#008fe6] hover:underline"
            >
              Ingresar con correo/cédula y contraseña
            </button>
          )}
          {mode !== "register" && (
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError("");
              }}
              className="text-xs text-slate-600 hover:underline"
            >
              ¿No tienes cuenta? Regístrate aquí
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

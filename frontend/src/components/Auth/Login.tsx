/* eslint-disable i18next/no-literal-string */
import careConfig from "@careConfig";
import { useMutation } from "@tanstack/react-query";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { Link, useQueryParams } from "raviger";
import { useEffect, useState } from "react";
import ReCaptcha from "react-google-recaptcha";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
  UserCheck,
} from "lucide-react";

import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { ForgotPasswordPanel } from "@/components/Auth/ForgotPasswordPanel";
import {
  authSlideTransition,
  authSlideVariants,
} from "@/components/Auth/authMotion";
import CircularProgress from "@/components/Common/CircularProgress";
import LanguageSelectorLogin from "@/components/Common/LanguageSelectorLogin";

import { useAuthContext } from "@/hooks/useAuthUser";

import { LocalStorageKeys } from "@/common/constants";

import FiltersCache from "@/Utils/FiltersCache";
import ViewCache from "@/Utils/ViewCache";
import mutate from "@/Utils/request/mutate";
import { HTTPError } from "@/Utils/request/types";
import authApi from "@/types/auth/authApi";
import { TokenData } from "@/types/otp/otp";

import { clearQueryPersistenceCache } from "@/Utils/request/queryClient";
import { invalidateAllPaymentReconcilationLocationCaches } from "@/atoms/paymentReconcilationLocationAtom";
import { clearQueuePractitionerCache } from "@/atoms/queuePractitionerAtom";
import { AuthHero } from "./AuthHero";

type LoginMode = "patient" | "staff";

interface LoginProps {
  forgot?: boolean;
}

const Login = (props: LoginProps) => {
  const { signIn, patientLogin, isAuthenticating } = useAuthContext();
  const { reCaptchaSiteKey, resendOtpTimeout, disablePatientLogin } =
    careConfig;
  const initForm: any = {
    username: "",
    password: "",
  };
  const { forgot } = props;
  const [params, setQueryParams] = useQueryParams();
  const { mode } = params;
  const initErr: any = {};
  const [form, setForm] = useState(initForm);
  const [errors, setErrors] = useState(initErr);
  const [isCaptchaEnabled, setCaptcha] = useState(false);
  const { t } = useTranslation();
  const [forgotPassword, setForgotPassword] = useState(forgot);
  const [tabDirection, setTabDirection] = useState(1);
  const [authDirection, setAuthDirection] = useState(1);
  const activeTab: LoginMode =
    disablePatientLogin || mode === "staff" ? "staff" : "patient";

  const openForgotPassword = () => {
    setAuthDirection(1);
    setForgotPassword(true);
  };

  const closeForgotPassword = () => {
    setAuthDirection(-1);
    setForgotPassword(false);
  };
  const [patientAuthMode, setPatientAuthMode] = useState<"password" | "otp">(
    "password",
  );
  const [isOtpSent, setIsOtpSent] = useState(false);
  const [patientEmail, setPatientEmail] = useState("");
  const [patientPassword, setPatientPassword] = useState("");
  const [showPatientPassword, setShowPatientPassword] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState<string>("");
  const [otpValidationError, setOtpValidationError] = useState<string>("");
  const [resendOtpCountdown, setResendOtpCountdown] = useState(0);
  const [focusedField, setFocusedField] = useState<
    | "username"
    | "password"
    | "phone"
    | "patientEmail"
    | "patientPassword"
    | null
  >(null);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockActivo, setCapsLockActivo] = useState(false);

  const checkCapsLock = (e: React.KeyboardEvent) => {
    if (e.getModifierState) {
      setCapsLockActivo(e.getModifierState("CapsLock"));
    }
  };

  // Timer Function for resend OTP
  useEffect(() => {
    if (resendOtpCountdown <= 0) {
      return;
    }

    const timer = setInterval(() => {
      setResendOtpCountdown((prevTime) => prevTime - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [resendOtpCountdown]);

  // Remember the last login mode
  useEffect(() => {
    localStorage.setItem(LocalStorageKeys.loginPreference, activeTab);
  }, [activeTab]);

  // Send Email OTP Mutation
  const { mutate: sendOtp, isPending: sendOtpPending } = useMutation({
    mutationFn: async (data: { email: string }) => {
      const res = await fetch(
        `${careConfig.apiUrl}/api/patient_auth/send-email-otp/`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: data.email.trim().toLowerCase() }),
        },
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          body.detail || body.email || "No se pudo enviar el código al correo",
        );
      }
      return body;
    },
    onSuccess: () => {
      setIsOtpSent(true);
      setOtpError("");
      toast.success("Código enviado a tu correo electrónico");
    },
    onError: (error: Error) => {
      setOtpError(error.message || "No se pudo enviar el código al correo");
    },
  });

  // Verify Email OTP Mutation
  const { mutate: verifyOtp, isPending: verifyOtpPending } = useMutation({
    mutationFn: async (data: { email: string; otp: string }) => {
      const res = await fetch(
        `${careConfig.apiUrl}/api/patient_auth/verify-email-otp/`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: data.email.trim().toLowerCase(),
            otp: data.otp.trim(),
          }),
        },
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          body.otp || body.detail || "Código inválido o expirado",
        );
      }
      return body as {
        access: string;
        email?: string;
        phone_number?: string;
      };
    },
    onSuccess: async (response) => {
      if (response.access) {
        setOtpValidationError("");
        const tokenData: TokenData = {
          token: response.access,
          phoneNumber: response.phone_number || response.email || patientEmail,
          createdAt: new Date().toISOString(),
        };
        patientLogin(tokenData, `/patient/home`);
      }
    },
    onError: (error: Error) => {
      const msg = error.message || "Código inválido";
      setOtpValidationError(msg);
      toast.error(msg);
    },
  });

  // Patient Email + Password Login Mutation
  const { mutate: loginPatientPassword, isPending: patientPasswordPending } =
    useMutation({
      mutationFn: async (data: { email: string; password: string }) => {
        const res = await fetch(
          `${careConfig.apiUrl}/api/patient_auth/login/`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: data.email.trim().toLowerCase(),
              password: data.password,
            }),
          },
        );
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            body.detail || body.password || "Correo o contraseña incorrectos",
          );
        }
        return body as {
          access: string;
          email?: string;
          phone_number?: string;
        };
      },
      onSuccess: (response) => {
        if (response.access) {
          setOtpError("");
          const tokenData: TokenData = {
            token: response.access,
            phoneNumber:
              response.phone_number || response.email || patientEmail,
            createdAt: new Date().toISOString(),
          };
          patientLogin(tokenData, `/patient/home`);
        }
      },
      onError: (error: Error) => {
        const msg = error.message || "Correo o contraseña incorrectos";
        setOtpError(msg);
        toast.error(msg);
      },
    });

  // Forgot Password Mutation
  const { mutate: submitForgetPassword, isPending: forgotPasswordPending } =
    useMutation({
      mutationFn: mutate(authApi.forgotPassword),
      onSuccess: () => {
        toast.success(t("password_sent"));
      },
    });

  // Login form validation
  const handleChange = (e: any) => {
    const { value, name } = e.target;
    const fieldValue = Object.assign({}, form);
    const errorField = Object.assign({}, errors);
    if (errorField[name]) {
      errorField[name] = null;
      setErrors(errorField);
    }
    fieldValue[name] = value;
    if (name === "username") {
      fieldValue[name] = value.toLowerCase();
    }
    setForm(fieldValue);
  };

  const validateData = () => {
    let hasError = false;
    const err = Object.assign({}, errors);
    Object.keys(form).forEach((key) => {
      if (
        typeof form[key] === "string" &&
        key !== "password" &&
        key !== "confirm"
      ) {
        if (!form[key].match(/\w/)) {
          hasError = true;
          err[key] = "field_required";
        }
      }
      if (!form[key]) {
        hasError = true;
        err[key] = "field_required";
      }
    });
    if (hasError) {
      setErrors(err);
      return false;
    }
    return form;
  };

  const handleSubmit = async (e: React.SubmitEvent) => {
    e.preventDefault();
    ViewCache.invalidateAll();
    const validated = validateData();
    if (!validated) return;

    FiltersCache.invalidateAll();
    invalidateAllPaymentReconcilationLocationCaches();
    clearQueuePractitionerCache();
    clearQueryPersistenceCache();
    try {
      await signIn(validated);
    } catch (error) {
      if (error instanceof HTTPError) {
        setCaptcha(error.status == 429);
      }
    }
  };

  const validateForgetData = () => {
    let hasError = false;
    const err = Object.assign({}, errors);

    if (typeof form.username === "string") {
      if (!form.username.match(/\w/)) {
        hasError = true;
        err.username = "field_required";
      }
    }
    if (!form.username) {
      hasError = true;
      err.username = "field_required";
    }

    if (hasError) {
      setErrors(err);
      return false;
    }
    return form;
  };
  const handleForgetSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const valid = validateForgetData();
    if (!valid) return;

    submitForgetPassword(valid);
  };

  const onCaptchaChange = (value: any) => {
    if (value && isCaptchaEnabled) {
      const formCaptcha = { ...form };
      formCaptcha["g-recaptcha-response"] = value;
      setForm(formCaptcha);
    }
  };

  // Handle Patient Auth (email + password or email OTP)
  const handlePatientLogin = async (e: React.SubmitEvent) => {
    e.preventDefault();
    const emailClean = patientEmail.trim().toLowerCase();
    if (!emailClean || !emailClean.includes("@")) {
      setOtpError("Ingresa un correo electrónico válido");
      return;
    }

    if (patientAuthMode === "password") {
      if (!patientPassword) {
        setOtpError("Ingresa tu contraseña");
        return;
      }
      loginPatientPassword({ email: emailClean, password: patientPassword });
      return;
    }

    if (!isOtpSent) {
      sendOtp({ email: emailClean });
      setResendOtpCountdown(resendOtpTimeout);
    } else {
      verifyOtp({ email: emailClean, otp });
    }
  };

  const resetPatientLogin = () => {
    setIsOtpSent(false);
    setPatientEmail("");
    setPatientPassword("");
    setOtp("");
    setOtpError("");
    setOtpValidationError("");
  };

  // Loading state derived from mutations
  const isLoading =
    isAuthenticating ||
    sendOtpPending ||
    verifyOtpPending ||
    patientPasswordPending;

  const renderStaffForm = () => (
    <motion.form
      key="staff-form"
      custom={tabDirection}
      variants={authSlideVariants}
      initial="enter"
      animate="center"
      exit="exit"
      transition={authSlideTransition}
      onSubmit={handleSubmit}
      className="space-y-3.5"
    >
      {/* Campo Usuario */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label
            htmlFor="username"
            className={cn(
              "text-xs font-semibold transition-colors duration-200",
              focusedField === "username" ? "text-[#246a92]" : "text-slate-700",
            )}
          >
            {t("username")}
          </Label>
          {focusedField === "username" && (
            <motion.span
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#3a9bd0]"
            >
              <span className="size-1.5 rounded-full bg-[#00a3ff] animate-pulse" />
              {t("active")}
            </motion.span>
          )}
        </div>

        <motion.div
          animate={{
            scale: focusedField === "username" ? 1.008 : 1,
            boxShadow:
              focusedField === "username"
                ? "0 0 0 3px rgba(58, 155, 208, 0.14), 0 4px 12px -2px rgba(58, 155, 208, 0.15)"
                : "0 1px 2px 0 rgba(0, 0, 0, 0.03)",
            borderColor: errors.username
              ? "#ef4444"
              : focusedField === "username"
                ? "#3a9bd0"
                : "#e2e8f0",
            backgroundColor:
              focusedField === "username" ? "#ffffff" : "#f8fafc",
          }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="relative flex items-center rounded-xl border overflow-hidden h-10"
        >
          <motion.div
            animate={{
              scale: focusedField === "username" ? 1.12 : 1,
              color: focusedField === "username" ? "#3a9bd0" : "#94a3b8",
            }}
            transition={{ duration: 0.2 }}
            className="pl-3 pr-2 flex items-center pointer-events-none shrink-0"
          >
            <User className="size-4" />
          </motion.div>
          <input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            value={form.username}
            onFocus={() => setFocusedField("username")}
            onBlur={() => setFocusedField(null)}
            onChange={handleChange}
            onKeyDown={checkCapsLock}
            onKeyUp={checkCapsLock}
            placeholder={t("login_username_placeholder")}
            className="w-full h-full pr-3 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 border-0 ring-0 focus:ring-0 focus:border-0 focus:outline-none focus-visible:ring-0 focus-visible:outline-none shadow-none"
          />
        </motion.div>
        {errors.username && (
          <p className="text-xs text-red-500">{t(errors.username)}</p>
        )}
      </div>

      {/* Campo Contraseña */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label
            htmlFor="password"
            className={cn(
              "text-xs font-semibold transition-colors duration-200",
              focusedField === "password" ? "text-[#246a92]" : "text-slate-700",
            )}
          >
            {t("password")}
          </Label>
          {focusedField === "password" && (
            <motion.span
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#3a9bd0]"
            >
              <span className="size-1.5 rounded-full bg-[#00a3ff] animate-pulse" />
              {t("login_field_secure")}
            </motion.span>
          )}
        </div>

        <motion.div
          animate={{
            scale: focusedField === "password" ? 1.008 : 1,
            boxShadow:
              focusedField === "password"
                ? "0 0 0 3px rgba(58, 155, 208, 0.14), 0 4px 12px -2px rgba(58, 155, 208, 0.15)"
                : "0 1px 2px 0 rgba(0, 0, 0, 0.03)",
            borderColor: errors.password
              ? "#ef4444"
              : focusedField === "password"
                ? "#3a9bd0"
                : "#e2e8f0",
            backgroundColor:
              focusedField === "password" ? "#ffffff" : "#f8fafc",
          }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="relative flex items-center rounded-xl border overflow-hidden h-10"
        >
          <motion.div
            animate={{
              scale: focusedField === "password" ? 1.12 : 1,
              color: focusedField === "password" ? "#3a9bd0" : "#94a3b8",
            }}
            transition={{ duration: 0.2 }}
            className="pl-3 pr-2 flex items-center pointer-events-none shrink-0"
          >
            <Lock className="size-4" />
          </motion.div>
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            value={form.password}
            onFocus={() => setFocusedField("password")}
            onBlur={() => setFocusedField(null)}
            onChange={handleChange}
            onKeyDown={checkCapsLock}
            onKeyUp={checkCapsLock}
            placeholder="••••••••"
            className="w-full h-full pr-10 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 border-0 ring-0 focus:ring-0 focus:border-0 focus:outline-none focus-visible:ring-0 focus-visible:outline-none shadow-none"
          />
          <motion.button
            whileHover={{ scale: 1.12 }}
            whileTap={{ scale: 0.88 }}
            type="button"
            tabIndex={-1}
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-2 p-1 rounded-md text-slate-400 hover:text-[#3a9bd0] hover:bg-[#3a9bd0]/10 transition-colors"
          >
            {showPassword ? (
              <EyeOff className="size-4" />
            ) : (
              <Eye className="size-4" />
            )}
          </motion.button>
        </motion.div>

        {capsLockActivo && (
          <motion.div
            initial={{ opacity: 0, y: -3 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-[11px] font-medium"
          >
            <span>{t("login_caps_lock_active")}</span>
          </motion.div>
        )}
        {errors.password && (
          <p className="text-xs text-red-500">{t(errors.password)}</p>
        )}
      </div>

      {isCaptchaEnabled && reCaptchaSiteKey && (
        <div className="py-2">
          <ReCaptcha sitekey={reCaptchaSiteKey} onChange={onCaptchaChange} />
        </div>
      )}

      <div className="flex justify-end pt-0.5">
        <Button
          variant="link"
          type="button"
          onClick={openForgotPassword}
          className="h-auto p-0 text-xs font-medium text-[#246a92] hover:text-[#3a9bd0]"
        >
          {t("forget_password")}
        </Button>
      </div>

      <motion.div
        whileHover={{ scale: 1.015, y: -1 }}
        whileTap={{ scale: 0.985 }}
        transition={{ duration: 0.15 }}
      >
        <Button
          type="submit"
          className="group/btn w-full h-10 rounded-xl text-sm font-semibold shadow-sm shadow-[#3a9bd0]/25 hover:shadow-md hover:shadow-[#3a9bd0]/35 transition-all bg-[#3a9bd0] hover:bg-[#2a80b0] text-white"
          disabled={isLoading}
        >
          {isLoading ? (
            <CircularProgress className="text-white" />
          ) : (
            <span className="inline-flex items-center justify-center gap-2">
              <span>{t("login")}</span>
              <ArrowRight className="size-4 transition-transform duration-200 group-hover/btn:translate-x-1" />
            </span>
          )}
        </Button>
      </motion.div>
    </motion.form>
  );

  return (
    <div className="relative flex min-h-screen flex-col md:h-screen md:flex-row">
      <AuthHero />

      {/* Login Forms Section */}
      <div className="login-hero-form flex flex-1 items-center justify-center p-4 sm:p-6 md:p-8 w-full md:w-1/2 min-h-screen md:min-h-0 overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-[400px] space-y-3 my-auto"
        >
          <Card className="group/card w-full rounded-2xl border border-white/60 md:border-slate-200/90 shadow-[0_24px_60px_-12px_rgba(3,37,76,0.45)] md:shadow-[0_14px_45px_-8px_rgba(58, 155, 208,0.16),0_4px_16px_-2px_rgba(15,23,42,0.05)] hover:shadow-[0_24px_60px_-10px_rgba(58, 155, 208,0.26)] hover:border-[#3a9bd0]/40 bg-white/95 md:bg-white backdrop-blur-xl overflow-hidden transition-all duration-300">
            <CardHeader className="space-y-1 px-6 pt-5 pb-3 items-center text-center">
              <motion.img
                src="/images/LogoRAG.png"
                alt="Logo SIGMED"
                initial={{ opacity: 0, scale: 0.88 }}
                animate={{ opacity: 1, scale: 1 }}
                whileHover={{ scale: 1.07, rotate: 1.5 }}
                transition={{ type: "spring", stiffness: 260, damping: 18 }}
                className="h-24 w-24 sm:h-28 sm:w-28 mb-1.5 object-contain select-none drop-shadow-xs cursor-pointer"
              />
              <AnimatePresence initial={false}>
                {!forgotPassword && (
                  <motion.div
                    key="login-welcome-header"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className="space-y-1 overflow-hidden w-full"
                  >
                    <CardTitle className="font-display text-xl sm:text-[22px] font-bold tracking-tight text-slate-900">
                      {t("welcome_back")}
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-500">
                      {t("sign_in_to_your_account_to_continue")}
                    </CardDescription>
                  </motion.div>
                )}
              </AnimatePresence>
            </CardHeader>
            <CardContent className="px-6 pb-5 pt-0">
              <div className="overflow-hidden px-1.5 -mx-1.5 py-1.5 -my-1.5">
                <AnimatePresence
                  mode="wait"
                  custom={authDirection}
                  initial={false}
                >
                  {forgotPassword ? (
                    <motion.div
                      key="forgot-password-view"
                      custom={authDirection}
                      variants={authSlideVariants}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={authSlideTransition}
                    >
                      <ForgotPasswordPanel
                        username={form.username}
                        usernameError={errors.username}
                        onUsernameChange={handleChange}
                        onSubmitEmail={handleForgetSubmit}
                        onBackToLogin={closeForgotPassword}
                        isSubmitting={isLoading || forgotPasswordPending}
                      />
                    </motion.div>
                  ) : disablePatientLogin ? (
                    <motion.div
                      key="staff-only-view"
                      custom={authDirection}
                      variants={authSlideVariants}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={authSlideTransition}
                    >
                      {renderStaffForm()}
                    </motion.div>
                  ) : (
                    <motion.div
                      key="login-tabs-view"
                      custom={authDirection}
                      variants={authSlideVariants}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={authSlideTransition}
                    >
                      <Tabs
                        value={activeTab}
                        onValueChange={(value) => {
                          const nextMode = value as LoginMode;
                          setTabDirection(nextMode === "staff" ? 1 : -1);
                          setQueryParams({ mode: nextMode });
                          if (nextMode === "staff") {
                            resetPatientLogin();
                          } else {
                            setForgotPassword(false);
                          }
                        }}
                      >
                        <TabsList className="grid grid-cols-2 w-full h-10 p-1 bg-slate-100 rounded-xl mb-4 border border-slate-200/80">
                          {!disablePatientLogin && (
                            <TabsTrigger
                              className="relative w-full h-full text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 text-slate-600 data-[state=active]:bg-transparent data-[state=active]:text-[#246a92] data-[state=active]:shadow-none transition-colors select-none"
                              value="patient"
                            >
                              {activeTab === "patient" && (
                                <motion.span
                                  layoutId="login-mode-pill"
                                  transition={{
                                    type: "spring",
                                    stiffness: 380,
                                    damping: 32,
                                  }}
                                  className="absolute inset-0 rounded-lg bg-white shadow-xs"
                                />
                              )}
                              <span className="relative z-10 inline-flex items-center justify-center gap-1.5 min-w-0">
                                <User className="size-3.5 shrink-0 text-[#00a3ff]" />
                                <span className="truncate">{t("patient")}</span>
                              </span>
                            </TabsTrigger>
                          )}
                          <TabsTrigger
                            className="relative w-full h-full text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 text-slate-600 data-[state=active]:bg-transparent data-[state=active]:text-[#0076be] data-[state=active]:shadow-none transition-colors select-none"
                            value="staff"
                          >
                            {activeTab === "staff" && (
                              <motion.span
                                layoutId="login-mode-pill"
                                transition={{
                                  type: "spring",
                                  stiffness: 380,
                                  damping: 32,
                                }}
                                className="absolute inset-0 rounded-lg bg-white shadow-xs"
                              />
                            )}
                            <span className="relative z-10 inline-flex items-center justify-center gap-1.5 min-w-0">
                              <UserCheck className="size-3.5 shrink-0 text-[#00a3ff]" />
                              <span className="truncate">
                                {t("login_staff_tab")}
                              </span>
                            </span>
                          </TabsTrigger>
                        </TabsList>

                        <div
                          role="tabpanel"
                          className="overflow-hidden px-1.5 -mx-1.5 py-1.5 -my-1.5"
                        >
                          <AnimatePresence
                            mode="wait"
                            custom={tabDirection}
                            initial={false}
                          >
                            {activeTab === "staff" ? (
                              renderStaffForm()
                            ) : (
                              <motion.form
                                key="patient-form"
                                custom={tabDirection}
                                variants={authSlideVariants}
                                initial="enter"
                                animate="center"
                                exit="exit"
                                transition={authSlideTransition}
                                onSubmit={handlePatientLogin}
                                className="space-y-3.5"
                              >
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between">
                                    <Label
                                      htmlFor="patient-email"
                                      className={cn(
                                        "text-xs font-semibold transition-colors duration-200",
                                        focusedField === "patientEmail"
                                          ? "text-[#246a92]"
                                          : "text-slate-700",
                                      )}
                                    >
                                      Correo electrónico
                                    </Label>
                                  </div>
                                  <div className="relative flex items-center rounded-xl border border-slate-200 bg-slate-50 transition-all h-10 px-3 gap-2 focus-within:border-[#3a9bd0] focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgba(58,155,208,0.12)]">
                                    <Mail className="size-4 text-slate-400 shrink-0" />
                                    <input
                                      id="patient-email"
                                      name="patient-email"
                                      type="email"
                                      required
                                      autoComplete="email"
                                      placeholder="correo@ejemplo.com"
                                      disabled={
                                        patientAuthMode === "otp" && isOtpSent
                                      }
                                      value={patientEmail}
                                      onFocus={() =>
                                        setFocusedField("patientEmail")
                                      }
                                      onBlur={() => setFocusedField(null)}
                                      onChange={(e) => {
                                        setPatientEmail(e.target.value);
                                        setOtpError("");
                                        setOtpValidationError("");
                                      }}
                                      className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 border-0 ring-0 shadow-none focus:ring-0 focus:border-0 focus:outline-none focus-visible:ring-0 focus-visible:outline-none disabled:opacity-60"
                                    />
                                  </div>
                                </div>

                                {patientAuthMode === "password" ? (
                                  <div className="space-y-1.5">
                                    <Label
                                      htmlFor="patient-password"
                                      className={cn(
                                        "text-xs font-semibold transition-colors duration-200",
                                        focusedField === "patientPassword"
                                          ? "text-[#246a92]"
                                          : "text-slate-700",
                                      )}
                                    >
                                      Contraseña
                                    </Label>
                                    <div className="relative flex items-center rounded-xl border border-slate-200 bg-slate-50 transition-all h-10 px-3 gap-2 focus-within:border-[#3a9bd0] focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgba(58,155,208,0.12)]">
                                      <Lock className="size-4 text-slate-400 shrink-0" />
                                      <input
                                        id="patient-password"
                                        name="patient-password"
                                        type={
                                          showPatientPassword
                                            ? "text"
                                            : "password"
                                        }
                                        required
                                        autoComplete="current-password"
                                        placeholder="Ingresa tu contraseña"
                                        value={patientPassword}
                                        onFocus={() =>
                                          setFocusedField("patientPassword")
                                        }
                                        onBlur={() => setFocusedField(null)}
                                        onChange={(e) => {
                                          setPatientPassword(e.target.value);
                                          setOtpError("");
                                        }}
                                        className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 border-0 ring-0 shadow-none focus:ring-0 focus:border-0 focus:outline-none focus-visible:ring-0 focus-visible:outline-none"
                                      />
                                      <button
                                        type="button"
                                        tabIndex={-1}
                                        onClick={() =>
                                          setShowPatientPassword((v) => !v)
                                        }
                                        className="text-slate-400 hover:text-slate-600"
                                      >
                                        {showPatientPassword ? (
                                          <EyeOff className="size-4" />
                                        ) : (
                                          <Eye className="size-4" />
                                        )}
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  isOtpSent && (
                                    <div className="space-y-2">
                                      <Label
                                        htmlFor="otp"
                                        className="mb-2 block"
                                      >
                                        Ingresa el código de 6 dígitos enviado a
                                        tu correo
                                      </Label>
                                      <div className="flex justify-center">
                                        <InputOTP
                                          id="otp"
                                          value={otp}
                                          maxLength={6}
                                          pattern={REGEXP_ONLY_DIGITS}
                                          autoComplete="one-time-code"
                                          autoFocus
                                          onChange={(value) => {
                                            setOtp(value);
                                            setOtpValidationError("");
                                          }}
                                        >
                                          <InputOTPGroup>
                                            {[...Array(6)].map((_, index) => (
                                              <InputOTPSlot
                                                key={index}
                                                index={index}
                                                className={cn(
                                                  "size-10",
                                                  otpValidationError &&
                                                    "border-red-500 focus-visible:ring-red-500",
                                                )}
                                              />
                                            ))}
                                          </InputOTPGroup>
                                        </InputOTP>
                                      </div>
                                      {otpValidationError && (
                                        <p className="text-sm text-red-500 text-center">
                                          {otpValidationError}
                                        </p>
                                      )}
                                    </div>
                                  )
                                )}

                                {otpError && (
                                  <p className="text-xs text-red-500">
                                    {otpError}
                                  </p>
                                )}

                                <motion.div
                                  whileHover={{ scale: 1.015, y: -1 }}
                                  whileTap={{ scale: 0.985 }}
                                  transition={{ duration: 0.15 }}
                                >
                                  <Button
                                    type="submit"
                                    className="group/btn w-full h-10 rounded-xl text-sm font-semibold shadow-sm shadow-[#00a3ff]/25 hover:shadow-md hover:shadow-[#00a3ff]/35 transition-all bg-[#00a3ff] hover:bg-[#008fe6] text-white"
                                    disabled={
                                      isLoading ||
                                      !patientEmail.includes("@") ||
                                      (patientAuthMode === "password"
                                        ? !patientPassword
                                        : isOtpSent && otp.length !== 6)
                                    }
                                  >
                                    {isLoading ? (
                                      <CircularProgress className="text-white" />
                                    ) : (
                                      <span className="inline-flex items-center justify-center gap-2">
                                        <span>
                                          {patientAuthMode === "password"
                                            ? "Ingresar"
                                            : isOtpSent
                                              ? "Verificar código"
                                              : "Enviar código al correo"}
                                        </span>
                                        <ArrowRight className="size-4 transition-transform duration-200 group-hover/btn:translate-x-1" />
                                      </span>
                                    )}
                                  </Button>
                                </motion.div>

                                <div className="text-center">
                                  <Button
                                    type="button"
                                    variant="link"
                                    className="h-auto p-0 text-xs text-[#008fe6]"
                                    onClick={() => {
                                      setPatientAuthMode((m) =>
                                        m === "password" ? "otp" : "password",
                                      );
                                      setIsOtpSent(false);
                                      setOtp("");
                                      setOtpError("");
                                      setOtpValidationError("");
                                    }}
                                  >
                                    {patientAuthMode === "password"
                                      ? "¿Prefieres ingresar con código OTP al correo?"
                                      : "Ingresar con correo y contraseña"}
                                  </Button>
                                </div>

                                {patientAuthMode === "otp" && isOtpSent && (
                                  <div className="flex flex-col items-center gap-2 text-center">
                                    {resendOtpCountdown <= 0 ? (
                                      <Button
                                        variant="link"
                                        type="button"
                                        className="h-auto p-0 text-xs"
                                        onClick={() => {
                                          sendOtp({
                                            email: patientEmail
                                              .trim()
                                              .toLowerCase(),
                                          });
                                          setResendOtpCountdown(
                                            resendOtpTimeout,
                                          );
                                        }}
                                      >
                                        Reenviar código al correo
                                      </Button>
                                    ) : (
                                      <p className="text-xs text-gray-500">
                                        Reenviar en {resendOtpCountdown}s
                                      </p>
                                    )}
                                    <Button
                                      variant="link"
                                      type="button"
                                      className="h-auto p-0 text-xs text-slate-600"
                                      onClick={() => {
                                        setIsOtpSent(false);
                                        setOtp("");
                                        setOtpError("");
                                        setOtpValidationError("");
                                      }}
                                    >
                                      Cambiar correo electrónico
                                    </Button>
                                  </div>
                                )}
                              </motion.form>
                            )}
                          </AnimatePresence>
                        </div>
                      </Tabs>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </CardContent>
          </Card>

          <div className="flex flex-col items-center gap-2 pt-1">
            <Link
              href="/descargar-app"
              className="inline-flex items-center gap-2 rounded-xl border border-[#00a3ff]/30 bg-white/90 px-4 py-2 text-xs font-semibold text-[#03254c] shadow-xs hover:bg-[#00a3ff]/10 hover:border-[#00a3ff]/60 transition-colors"
            >
              <span>{t("download_sigmed_app_movil")}</span>
              <ArrowRight className="size-3.5 text-[#00a3ff]" />
            </Link>
            <LanguageSelectorLogin />
          </div>
          <p className="text-center text-[11px] font-medium text-white/80 md:hidden pt-1 pb-2">
            {t("login_regional_footer")}
          </p>
        </motion.div>
      </div>
    </div>
  );
};

export default Login;

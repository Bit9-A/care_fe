import logging
import secrets
import string
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.core.mail import send_mail
from django.core.validators import validate_email
from django.db.models import Sum
from django.utils import timezone
from rest_framework.exceptions import Throttled, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from care.utils.models.validators import mobile_validator
from config.patient_otp_authentication import (
    JWTTokenPatientAuthentication,
    OTPAuthenticatedPermission,
)
from config.patient_otp_token import PatientToken

from .models import EmailOTP, PatientAccount

logger = logging.getLogger(__name__)

OTP_LENGTH = 6
OTP_EXPIRY_MINUTES = 10
OTP_MAX_SENDS = 5
OTP_MAX_FAILURES = 5
MIN_PASSWORD_LENGTH = 8


def _normalize_email(raw: str) -> str:
    email = (raw or "").strip().lower()
    try:
        validate_email(email)
    except Exception as e:
        raise ValidationError({"email": "Correo electrónico inválido."}) from e
    return email


def _normalize_phone(raw: str) -> str:
    phone = (raw or "").strip()
    try:
        mobile_validator(phone)
    except Exception as e:
        raise ValidationError(
            {"phone_number": "Número de teléfono inválido (use formato +584141234567)."}
        ) from e
    return phone


def _failure_count(email: str) -> int:
    since = timezone.now() - timedelta(minutes=15)
    total = EmailOTP.objects.filter(
        email=email,
        modified_date__gte=since,
        failed_attempts__gt=0,
    ).aggregate(total=Sum("failed_attempts"))["total"]
    return total or 0


def _issue_token(phone_number: str) -> str:
    token = PatientToken()
    token["phone_number"] = phone_number
    return str(token)


class SendEmailOTPView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        email = _normalize_email(request.data.get("email", ""))
        account = PatientAccount.objects.filter(email=email).first()

        if not account:
            phone_raw = request.data.get("phone_number", "")
            if phone_raw:
                _normalize_phone(phone_raw)

        if _failure_count(email) >= OTP_MAX_FAILURES:
            raise Throttled(
                detail="Demasiados intentos fallidos. Intente de nuevo en 15 minutos."
            )

        recent_sends = EmailOTP.objects.filter(
            email=email,
            created_date__gte=timezone.now() - timedelta(minutes=10),
        ).count()
        if recent_sends >= OTP_MAX_SENDS:
            raise ValidationError(
                {"email": "Se superó el límite de envíos. Espere unos minutos."}
            )

        code = "".join(secrets.choice(string.digits) for _ in range(OTP_LENGTH))
        EmailOTP.objects.filter(email=email, is_used=False).update(is_used=True)
        EmailOTP.objects.create(email=email, code=code)

        send_mail(
            subject="Código de acceso - SPNS Citas",
            message=(
                f"Su código de verificación para SPNS Citas es: {code}\n\n"
                f"Válido por {OTP_EXPIRY_MINUTES} minutos. No comparta este código."
            ),
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[email],
            fail_silently=False,
        )

        if not settings.IS_PRODUCTION:
            logger.info("Email OTP for %s: %s", email, code)

        return Response(
            {
                "status": "sent",
                "has_password": bool(account and account.password_hash),
            }
        )


class VerifyEmailOTPView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        email = _normalize_email(request.data.get("email", ""))
        otp_code = str(request.data.get("otp", "")).strip()
        if len(otp_code) != OTP_LENGTH:
            raise ValidationError({"otp": "El código debe tener 6 dígitos."})

        if _failure_count(email) >= OTP_MAX_FAILURES:
            raise Throttled(
                detail="Demasiados intentos fallidos. Intente de nuevo en 15 minutos."
            )

        otp_obj = (
            EmailOTP.objects.filter(email=email, is_used=False)
            .order_by("-created_date")
            .first()
        )
        if not otp_obj:
            raise ValidationError({"otp": "No hay un código activo para este correo."})

        if timezone.now() - otp_obj.created_date > timedelta(minutes=OTP_EXPIRY_MINUTES):
            otp_obj.is_used = True
            otp_obj.save(update_fields=["is_used", "modified_date"])
            raise ValidationError({"otp": "El código ha expirado. Solicite uno nuevo."})

        if otp_obj.code != otp_code:
            otp_obj.failed_attempts += 1
            otp_obj.save(update_fields=["failed_attempts", "modified_date"])
            raise ValidationError({"otp": "Código incorrecto."})

        account = PatientAccount.objects.filter(email=email).first()
        if not account:
            phone_number = _normalize_phone(request.data.get("phone_number", ""))
            account = PatientAccount.objects.create(
                email=email,
                phone_number=phone_number,
                is_email_verified=True,
            )
        elif not account.is_email_verified:
            account.is_email_verified = True
            account.save(update_fields=["is_email_verified", "modified_date"])

        otp_obj.is_used = True
        otp_obj.save(update_fields=["is_used", "modified_date"])

        return Response(
            {
                "access": _issue_token(account.phone_number),
                "email": account.email,
                "phone_number": account.phone_number,
                "has_password": bool(account.password_hash),
            }
        )


class SetPasswordView(APIView):
    authentication_classes = [JWTTokenPatientAuthentication]
    permission_classes = [OTPAuthenticatedPermission]

    def post(self, request):
        password = str(request.data.get("password", ""))
        if len(password) < MIN_PASSWORD_LENGTH:
            raise ValidationError(
                {
                    "password": f"La contraseña debe tener al menos {MIN_PASSWORD_LENGTH} caracteres."
                }
            )

        account = PatientAccount.objects.filter(
            phone_number=request.user.phone_number,
            is_email_verified=True,
        ).first()
        if not account:
            raise ValidationError(
                {"detail": "Debe verificar su correo electrónico antes de crear una contraseña."}
            )

        account.password_hash = make_password(password)
        account.save(update_fields=["password_hash", "modified_date"])
        return Response({"status": "password_set"})


class PasswordLoginView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        email = _normalize_email(request.data.get("email", ""))
        password = str(request.data.get("password", ""))
        if not password:
            raise ValidationError({"password": "Ingrese su contraseña."})

        account = PatientAccount.objects.filter(email=email).first()
        if not account or not account.password_hash:
            raise ValidationError(
                {"detail": "Correo o contraseña incorrectos, o aún no configuró una contraseña."}
            )

        if not check_password(password, account.password_hash):
            raise ValidationError({"detail": "Correo o contraseña incorrectos."})

        return Response(
            {
                "access": _issue_token(account.phone_number),
                "email": account.email,
                "phone_number": account.phone_number,
                "has_password": True,
            }
        )

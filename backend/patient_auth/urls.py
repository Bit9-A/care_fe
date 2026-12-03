from django.urls import path

from .views import (
    PasswordLoginView,
    SendEmailOTPView,
    SetPasswordView,
    VerifyEmailOTPView,
)

urlpatterns = [
    path("send-email-otp/", SendEmailOTPView.as_view(), name="send-email-otp"),
    path("verify-email-otp/", VerifyEmailOTPView.as_view(), name="verify-email-otp"),
    path("set-password/", SetPasswordView.as_view(), name="set-password"),
    path("login/", PasswordLoginView.as_view(), name="password-login"),
]

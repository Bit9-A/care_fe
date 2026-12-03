from django.core import mail
from django.test import TestCase
from rest_framework.test import APIClient

from patient_auth.models import EmailOTP, PatientAccount


class PatientAuthTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_email_otp_set_password_and_password_login(self):
        res = self.client.post(
            "/api/patient_auth/send-email-otp/",
            {"email": "Paciente@Ejemplo.com", "phone_number": "+584141234567"},
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        self.assertFalse(res.data["has_password"])
        self.assertEqual(len(mail.outbox), 1)

        otp = EmailOTP.objects.get(email="paciente@ejemplo.com")
        verify_res = self.client.post(
            "/api/patient_auth/verify-email-otp/",
            {
                "email": "paciente@ejemplo.com",
                "phone_number": "+584141234567",
                "otp": otp.code,
            },
            format="json",
        )
        self.assertEqual(verify_res.status_code, 200)
        self.assertIn("access", verify_res.data)
        self.assertFalse(verify_res.data["has_password"])

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {verify_res.data['access']}")
        weak_res = self.client.post(
            "/api/patient_auth/set-password/",
            {"password": "123"},
            format="json",
        )
        self.assertEqual(weak_res.status_code, 400)

        pw_res = self.client.post(
            "/api/patient_auth/set-password/",
            {"password": "MiClaveSegura2026"},
            format="json",
        )
        self.assertEqual(pw_res.status_code, 200)

        self.client.credentials()
        bad_login = self.client.post(
            "/api/patient_auth/login/",
            {"email": "paciente@ejemplo.com", "password": "wrong"},
            format="json",
        )
        self.assertEqual(bad_login.status_code, 400)

        good_login = self.client.post(
            "/api/patient_auth/login/",
            {"email": "paciente@ejemplo.com", "password": "MiClaveSegura2026"},
            format="json",
        )
        self.assertEqual(good_login.status_code, 200)
        self.assertIn("access", good_login.data)
        self.assertTrue(PatientAccount.objects.filter(email="paciente@ejemplo.com").exists())

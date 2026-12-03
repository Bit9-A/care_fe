from django.db import models


class PatientAccount(models.Model):
    email = models.EmailField(unique=True)
    phone_number = models.CharField(max_length=20, db_index=True)
    password_hash = models.CharField(max_length=255, blank=True, default="")
    is_email_verified = models.BooleanField(default=False)
    created_date = models.DateTimeField(auto_now_add=True)
    modified_date = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_date"]

    def __str__(self) -> str:
        return f"{self.email} ({self.phone_number})"


class EmailOTP(models.Model):
    email = models.EmailField(db_index=True)
    code = models.CharField(max_length=6)
    is_used = models.BooleanField(default=False)
    failed_attempts = models.IntegerField(default=0)
    created_date = models.DateTimeField(auto_now_add=True)
    modified_date = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_date"]

    def __str__(self) -> str:
        return f"{self.email} - {'used' if self.is_used else 'active'}"

from django.core.cache import cache
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from care.emr.models.organization import FacilityOrganizationUser
from care.emr.models.scheduling.schedule import SchedulableResource
from care.facility.models.facility import Facility
from tv_signage.auth import DeviceAuthentication, DevicePrincipal
from tv_signage.models import DisplaySpecialty, TvAuditLog, TvScreen
from tv_signage.services.enrollment import (
    EnrollmentError,
    claim_qr_pairing_session,
    create_enrollment_code,
    create_qr_pairing_session,
    logout_screen_device,
    poll_qr_pairing_session,
    redeem_enrollment_code,
    revoke_screen_device,
    verify_screen_pin,
)
from tv_signage.services.queue_flow import build_screen_snapshot, call_next_for_resource

MVP_MAX_PANELS = 4


class IsDeviceAuthenticated(BasePermission):
    def has_permission(self, request, view):
        return isinstance(request.user, DevicePrincipal)


def _user_can_manage_facility(user, facility) -> bool:
    if not user or not user.is_authenticated:
        return False
    if user.is_superuser:
        return True
    return FacilityOrganizationUser.objects.filter(
        user=user, organization__facility=facility, deleted=False
    ).exists()


def _get_authorized_screen(request, code: str) -> TvScreen | None:
    """Garantiza aislamiento estricto: un dispositivo solo accede a su propia pantalla."""
    screen = request.user.screen
    if screen.code != code or not screen.is_active or screen.revoked_at is not None:
        return None
    return screen


def _get_client_ip(request) -> str | None:
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


class QrPairingCreateView(APIView):
    """POST /api/tv_signage/v1/pairing-session/"""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        return Response(create_qr_pairing_session(), status=status.HTTP_201_CREATED)


class QrPairingStatusView(APIView):
    """GET /api/tv_signage/v1/pairing-session/{session_id}/status/"""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, session_id):
        poll_secret = request.META.get("HTTP_X_POLL_SECRET", "")
        try:
            data = poll_qr_pairing_session(str(session_id), poll_secret)
        except EnrollmentError as exc:
            return Response({"detail": exc.message}, status=exc.status_code)
        return Response(data, status=status.HTTP_200_OK)


class EnrollView(APIView):
    """POST /api/tv_signage/v1/enroll/"""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        raw_code = request.data.get("code", "")
        try:
            result = redeem_enrollment_code(raw_code, client_ip=_get_client_ip(request))
        except EnrollmentError as exc:
            return Response({"detail": exc.message}, status=exc.status_code)
        return Response(result, status=status.HTTP_200_OK)


class ScreenBootstrapView(APIView):
    """GET /api/tv-signage/v1/screens/{code}/bootstrap/"""

    authentication_classes = [DeviceAuthentication]
    permission_classes = [IsDeviceAuthenticated]

    def get(self, request, code: str):
        screen = _get_authorized_screen(request, code)
        if screen is None:
            return Response(status=status.HTTP_404_NOT_FOUND)

        return Response(
            {
                "screen": {
                    "id": str(screen.id),
                    "code": screen.code,
                    "name": screen.name,
                    "facility_id": str(screen.facility_id),
                    "facility_name": screen.facility.name,
                    "has_pin": bool(screen.pin_hash),
                },
                "layout": {
                    "mode": "specialty_grid",
                    "grid": "2x2" if screen.panels <= MVP_MAX_PANELS else "3x2",
                    "panels": screen.panels,
                    "rotation_s": screen.rotation_s,
                    "idle_video_s": screen.idle_video_s,
                },
                "polling_interval_ms": 2000,
                "heartbeat_interval_ms": 30000,
                "video": {
                    "playlist_id": screen.video_playlist_id,
                    "fallback": screen.video_fallback,
                },
            }
        )


class ScreenSnapshotView(APIView):
    """GET /api/tv-signage/v1/screens/{code}/snapshot/ (ETag + 304)."""

    authentication_classes = [DeviceAuthentication]
    permission_classes = [IsDeviceAuthenticated]

    def get(self, request, code: str):
        screen = _get_authorized_screen(request, code)
        if screen is None:
            return Response(status=status.HTTP_404_NOT_FOUND)

        payload, etag = build_screen_snapshot(screen)
        if_none_match = request.META.get("HTTP_IF_NONE_MATCH", "").strip()
        if if_none_match and if_none_match == etag:
            resp = Response(status=status.HTTP_304_NOT_MODIFIED)
            resp["ETag"] = etag
            return resp

        resp = Response(payload, status=status.HTTP_200_OK)
        resp["ETag"] = etag
        resp["Cache-Control"] = "private, max-age=2"
        return resp


class ScreenHeartbeatView(APIView):
    """POST /api/tv-signage/v1/screens/{code}/heartbeat/"""

    authentication_classes = [DeviceAuthentication]
    permission_classes = [IsDeviceAuthenticated]

    def post(self, request, code: str):
        screen = _get_authorized_screen(request, code)
        if screen is None:
            return Response(status=status.HTTP_404_NOT_FOUND)

        now = timezone.now()
        TvScreen.objects.filter(pk=screen.pk).update(last_heartbeat_at=now)
        return Response(
            {"status": "ok", "last_heartbeat_at": now.isoformat()},
            status=status.HTTP_200_OK,
        )


class ScreenLogoutView(APIView):
    """POST /api/tv_signage/v1/screens/{code}/logout/"""

    authentication_classes = [DeviceAuthentication]
    permission_classes = [IsDeviceAuthenticated]

    def post(self, request, code: str):
        screen = _get_authorized_screen(request, code)
        if screen is None:
            return Response(status=status.HTTP_404_NOT_FOUND)

        raw_pin = request.data.get("pin", "")
        if not verify_screen_pin(screen, raw_pin):
            return Response(
                {"detail": "PIN incorrecto."},
                status=status.HTTP_403_FORBIDDEN,
            )

        logout_screen_device(screen)
        return Response({"status": "logged_out"}, status=status.HTTP_200_OK)


class AdminScreenLinkCodeView(APIView):
    """POST /api/tv-signage/v1/admin/tv-citas/screens/{screen_id}/link-code/"""

    permission_classes = [IsAuthenticated]

    def post(self, request, screen_id):
        screen = get_object_or_404(TvScreen, pk=screen_id)
        if not _user_can_manage_facility(request.user, screen.facility):
            return Response(status=status.HTTP_404_NOT_FOUND)

        raw_code, record = create_enrollment_code(screen, created_by=request.user)
        return Response(
            {
                "code": raw_code,
                "expires_at": record.expires_at.isoformat(),
                "max_attempts": record.max_attempts,
            },
            status=status.HTTP_201_CREATED,
        )


class AdminScreenRevokeView(APIView):
    """POST /api/tv-signage/v1/admin/tv-citas/screens/{screen_id}/revoke/"""

    permission_classes = [IsAuthenticated]

    def post(self, request, screen_id):
        screen = get_object_or_404(TvScreen, pk=screen_id)
        if not _user_can_manage_facility(request.user, screen.facility):
            return Response(status=status.HTTP_404_NOT_FOUND)

        revoke_screen_device(screen, actor=request.user)
        return Response({"status": "revoked"}, status=status.HTTP_200_OK)


class AdminScreenPairQrView(APIView):
    """POST /api/tv_signage/v1/admin/tv-citas/screens/{screen_id}/pair-qr/"""

    permission_classes = [IsAuthenticated]

    def post(self, request, screen_id):
        screen = get_object_or_404(TvScreen, pk=screen_id)
        if not _user_can_manage_facility(request.user, screen.facility):
            return Response(status=status.HTTP_404_NOT_FOUND)

        raw_qr = (
            request.data.get("qr_payload") or request.data.get("session_id") or ""
        ).strip()
        session_id = raw_qr.removeprefix("sigmed-tv:").strip()
        if not session_id:
            return Response(
                {"detail": "Código QR inválido."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            claim_qr_pairing_session(screen, session_id, actor=request.user)
        except EnrollmentError as exc:
            return Response({"detail": exc.message}, status=exc.status_code)
        return Response(_serialize_admin_screen(screen), status=status.HTTP_200_OK)


class AdminCallNextView(APIView):
    """POST /api/tv-signage/v1/admin/tv-citas/queues/call-next/ (excepción D-54)."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        resource_id = request.data.get("resource_id")
        if not resource_id:
            return Response(
                {"detail": "resource_id es requerido."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        resource = get_object_or_404(
            SchedulableResource.objects.select_related("facility"),
            external_id=resource_id,
            deleted=False,
        )
        if not _user_can_manage_facility(request.user, resource.facility):
            return Response(status=status.HTTP_404_NOT_FOUND)

        event = call_next_for_resource(
            resource.facility_id,
            resource,
            auto_call_only=False,
            actor=request.user,
        )
        if event is None:
            return Response(
                {"detail": "No hay pacientes en espera en esta cola."},
                status=status.HTTP_200_OK,
            )

        TvAuditLog.objects.create(
            facility=resource.facility,
            action="OVERRIDE_CALL_NEXT",
            actor=request.user,
            detail={"event_id": str(event.id), "token": event.token_display},
        )
        return Response(
            {
                "call_id": str(event.id),
                "token": event.token_display,
                "id_masked": event.id_masked,
                "status": event.status,
            },
            status=status.HTTP_200_OK,
        )


def _serialize_admin_screen(screen: TvScreen) -> dict:
    return {
        "id": str(screen.id),
        "code": screen.code,
        "name": screen.name,
        "facility_id": str(screen.facility.external_id),
        "facility_name": screen.facility.name,
        "is_active": screen.is_active,
        "is_linked": bool(screen.device_id and screen.revoked_at is None),
        "panels": screen.panels,
        "rotation_s": screen.rotation_s,
        "next_count": screen.next_count,
        "idle_video_s": screen.idle_video_s,
        "auto_call_first": screen.auto_call_first,
        "last_heartbeat_at": (
            screen.last_heartbeat_at.isoformat() if screen.last_heartbeat_at else None
        ),
        "specialty_ids": [str(s_id) for s_id in screen.specialties.values_list("id", flat=True)],
    }


class AdminScreensListView(APIView):
    """GET / POST /api/tv_signage/v1/admin/tv-citas/screens/"""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = TvScreen.objects.select_related("facility").prefetch_related("specialties")
        facility_ext = request.query_params.get("facility_id")
        if facility_ext:
            qs = qs.filter(facility__external_id=facility_ext)

        if not request.user.is_superuser:
            fac_ids = FacilityOrganizationUser.objects.filter(
                user=request.user, deleted=False
            ).values_list("organization__facility_id", flat=True)
            qs = qs.filter(facility_id__in=fac_ids)

        return Response([_serialize_admin_screen(s) for s in qs])

    def post(self, request):
        data = request.data
        facility_ext = data.get("facility_id")
        code = (data.get("code") or "").strip()
        name = (data.get("name") or "").strip()
        if not facility_ext or not code or not name:
            return Response(
                {"detail": "facility_id, code y name son requeridos."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        facility = get_object_or_404(Facility, external_id=facility_ext)
        if not _user_can_manage_facility(request.user, facility):
            return Response(status=status.HTTP_404_NOT_FOUND)

        if TvScreen.objects.filter(facility=facility, code=code).exists():
            return Response(
                {"detail": f"Ya existe una pantalla con código {code} en esta sede."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        screen = TvScreen.objects.create(
            facility=facility,
            code=code,
            name=name,
            panels=int(data.get("panels") or 4),
            rotation_s=int(data.get("rotation_s") or 10),
            next_count=int(data.get("next_count") or 5),
            idle_video_s=int(data.get("idle_video_s") or 25),
            auto_call_first=bool(data.get("auto_call_first", True)),
        )
        spec_ids = data.get("specialty_ids") or []
        if spec_ids:
            specs = list(
                DisplaySpecialty.objects.filter(
                    id__in=spec_ids, facility=facility, is_active=True
                )
            )
            screen.specialties.set(specs)

        TvAuditLog.objects.create(
            facility=facility,
            screen=screen,
            action="SCREEN_CREATED",
            actor=request.user,
            detail={"code": screen.code, "name": screen.name},
        )
        return Response(_serialize_admin_screen(screen), status=status.HTTP_201_CREATED)


class AdminScreenDetailView(APIView):
    """GET / PATCH /api/tv_signage/v1/admin/tv-citas/screens/{screen_id}/"""

    permission_classes = [IsAuthenticated]

    def get(self, request, screen_id):
        screen = get_object_or_404(
            TvScreen.objects.select_related("facility").prefetch_related("specialties"),
            pk=screen_id,
        )
        if not _user_can_manage_facility(request.user, screen.facility):
            return Response(status=status.HTTP_404_NOT_FOUND)
        return Response(_serialize_admin_screen(screen))

    def patch(self, request, screen_id):
        screen = get_object_or_404(
            TvScreen.objects.select_related("facility").prefetch_related("specialties"),
            pk=screen_id,
        )
        if not _user_can_manage_facility(request.user, screen.facility):
            return Response(status=status.HTTP_404_NOT_FOUND)

        data = request.data
        for field in (
            "name",
            "code",
            "is_active",
            "panels",
            "rotation_s",
            "next_count",
            "idle_video_s",
            "auto_call_first",
        ):
            if field in data:
                setattr(screen, field, data[field])

        if "specialty_ids" in data:
            spec_ids = data["specialty_ids"] or []
            specs = list(
                DisplaySpecialty.objects.filter(
                    id__in=spec_ids, facility=screen.facility, is_active=True
                )
            )
            if len(specs) != len(set(spec_ids)):
                return Response(
                    {"detail": "Una o más especialidades no pertenecen a esta sede."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            screen.specialties.set(specs)

        screen.save()
        cache.delete(f"tv_snapshot:{screen.id}")
        TvAuditLog.objects.create(
            facility=screen.facility,
            screen=screen,
            action="SCREEN_UPDATED",
            actor=request.user,
            detail={"specialty_ids": [str(x) for x in data.get("specialty_ids", [])]}
            if "specialty_ids" in data
            else {},
        )
        return Response(_serialize_admin_screen(screen))


class AdminFacilitySpecialtiesView(APIView):
    """GET /api/tv_signage/v1/admin/tv-citas/facilities/{facility_id}/specialties/"""

    permission_classes = [IsAuthenticated]

    def get(self, request, facility_id):
        facility = get_object_or_404(Facility, external_id=facility_id)
        if not _user_can_manage_facility(request.user, facility):
            return Response(status=status.HTTP_404_NOT_FOUND)

        specs = DisplaySpecialty.objects.filter(
            facility=facility, is_active=True
        ).order_by("display_order", "name")
        return Response(
            [
                {
                    "id": str(s.id),
                    "name": s.name,
                    "shorthand": s.shorthand,
                    "room_label": s.room_label,
                    "display_order": s.display_order,
                    "avg_consult_min": s.avg_consult_min,
                    "is_sensitive": s.is_sensitive,
                }
                for s in specs
            ]
        )

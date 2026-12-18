import hmac
import json
import os
import secrets
import uuid
from datetime import timedelta

from django.contrib.auth import authenticate
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response

from ml_pipeline.cctv_detector import analyze_sample_video
from ml_pipeline.train_urgency_model import load_metrics, predict_urgency
from .models import (
    Ambulance,
    AppSetting,
    AuthToken,
    CCTVCamera,
    Hospital,
    Incident,
    Notification,
    ResponseLog,
    User,
    VehicleAlert,
)
from .regions import INDIA_REGIONS
from .serializers import (
    AmbulanceSerializer,
    CCTVCameraSerializer,
    HospitalSerializer,
    IncidentSerializer,
    NotificationSerializer,
    UserPublicSerializer,
    haversine_km,
)


def _create_notification(title, message, severity="INFO", recipient_role="ALL", incident=None):
    return Notification.objects.create(
        notification_id=f"NTF-{uuid.uuid4().hex[:6].upper()}",
        recipient_role=recipient_role,
        incident=incident,
        title=title[:140],
        message=message,
        severity=severity,
    )


def _resolve_user(request):
    auth_header = request.META.get("HTTP_AUTHORIZATION", "")
    if not auth_header.startswith("Bearer "):
        return None
    token_key = auth_header[7:].strip()
    if not token_key:
        return None
    token = (
        AuthToken.objects.select_related("user")
        .filter(key=token_key, expires_at__gt=timezone.now())
        .first()
    )
    if not token or not token.user.is_active:
        return None
    return token.user


def _require_roles(request, allowed_roles):
    user = _resolve_user(request)
    if user is None:
        return None, Response(
            {"error": "Authentication required. Sign in with an authorized role account."},
            status=status.HTTP_401_UNAUTHORIZED,
        )
    if user.role not in allowed_roles:
        return user, Response(
            {
                "error": f"Role '{user.role}' is not permitted for this action. Required: {', '.join(allowed_roles)}."
            },
            status=status.HTTP_403_FORBIDDEN,
        )
    return user, None


def _issue_token(user):
    token = AuthToken.objects.create(
        key=secrets.token_urlsafe(36),
        user=user,
        expires_at=timezone.now() + timedelta(hours=24),
    )
    return token.key


def _safe_float(val, default, min_v=-90.0, max_v=90.0):
    if val in (None, ""):
        return default
    try:
        num = float(val)
    except (TypeError, ValueError):
        return None
    if not (min_v <= num <= max_v):
        return None
    return num


def _safe_image_data(raw):
    if not raw:
        return ""
    val = str(raw).strip()
    if val.startswith("data:image/"):
        return val[:2_000_000]
    return ""


def _compute_hospital_recommendations(inc, hospitals):
    eff_urgency = inc.coordinator_urgency_override or inc.ai_urgency_suggestion
    desc_text = f"{inc.category} {inc.description} {inc.impact_indicator}".lower()
    needs_trauma = eff_urgency == "HIGH" or any(
        k in desc_text for k in ("trauma", "unconscious", "trapped", "pedestrian", "airbag", "pileup")
    )
    needs_imaging = any(k in desc_text for k in ("head", "neuro", "fracture", "skid", "unconscious"))

    speed_kmh = 34.0 if inc.road_type == "HIGHWAY" else 24.0
    results = []
    for h in hospitals:
        dist_km = haversine_km(inc.latitude, inc.longitude, h.latitude, h.longitude)
        est_min = max(3, round((dist_km / speed_kmh) * 60))
        fac_list = [f.strip() for f in (h.available_facilities or "").split(",") if f.strip()]
        fac_lower = " ".join(fac_list).lower()

        reasons = [f"Straight-line distance {dist_km} km (~{est_min} min planning estimate)"]
        score = max(0.0, 100.0 - dist_km * 7.5)

        if "emergency" in fac_lower or "casualty" in fac_lower or "er" in fac_lower:
            score += 8.0
            reasons.append("24x7 emergency department listed in directory")
        if needs_trauma and ("trauma" in fac_lower or "icu" in fac_lower):
            score += 18.0
            reasons.append(f"Listed trauma/ICU capability aligns with {eff_urgency} urgency")
        if needs_imaging and ("ct" in fac_lower or "mri" in fac_lower or "neuro" in fac_lower):
            score += 10.0
            reasons.append("Listed CT/MRI/neuro care matches reported incident category")
        if "blood bank" in fac_lower and ("bleed" in desc_text or "injur" in desc_text or eff_urgency == "HIGH"):
            score += 6.0
            reasons.append("Listed blood bank support in sample directory")

        results.append(
            {
                **HospitalSerializer(h).data,
                "distance_km": dist_km,
                "estimated_travel_min": est_min,
                "recommendation_score": round(score, 1),
                "recommendation_reasons": reasons,
                "disclaimer": "Sample facility directory only; not live bed, ICU, or ED availability.",
            }
        )
    results.sort(key=lambda x: (-x["recommendation_score"], x["distance_km"]))
    return results


def _compute_analytics(incidents):
    by_source = {"CCTV_ALERT": 0, "VEHICLE_ALERT": 0, "PUBLIC_REPORT": 0}
    by_urgency = {"HIGH": 0, "MEDIUM": 0, "LOW": 0}
    by_verification = {
        "PENDING_VERIFICATION": 0,
        "NEEDS_REVIEW": 0,
        "VERIFIED": 0,
        "REJECTED": 0,
    }
    by_response = {
        "ALERT_RECEIVED": 0,
        "INCIDENT_REVIEWED": 0,
        "INCIDENT_VERIFIED": 0,
        "AMBULANCE_ASSIGNED": 0,
        "AMBULANCE_EN_ROUTE": 0,
        "ARRIVAL_RECORDED": 0,
    }

    ver_delays = []
    assign_delays = []
    arrival_delays = []
    pending_over_10m = 0
    duplicates_linked = 0
    now = timezone.now()

    for inc in incidents:
        by_source[inc.source] = by_source.get(inc.source, 0) + 1
        eff_u = inc.coordinator_urgency_override or inc.ai_urgency_suggestion
        by_urgency[eff_u] = by_urgency.get(eff_u, 0) + 1
        by_verification[inc.verification_status] = by_verification.get(inc.verification_status, 0) + 1
        by_response[inc.response_status] = by_response.get(inc.response_status, 0) + 1

        if inc.duplicate_of_id:
            duplicates_linked += 1
        if inc.verification_status in ("PENDING_VERIFICATION", "NEEDS_REVIEW"):
            if (now - inc.timestamp).total_seconds() >= 600:
                pending_over_10m += 1

        logs = {log.milestone: log.created_at for log in inc.response_logs.all()}
        t0 = logs.get("Alert received", inc.timestamp)
        if "Incident verified" in logs:
            ver_delays.append(max(0.0, (logs["Incident verified"] - t0).total_seconds() / 60.0))
        if "Ambulance assigned" in logs:
            assign_delays.append(max(0.0, (logs["Ambulance assigned"] - t0).total_seconds() / 60.0))
        if "Arrival recorded" in logs:
            arrival_delays.append(max(0.0, (logs["Arrival recorded"] - t0).total_seconds() / 60.0))

    return {
        "total_incidents": len(incidents),
        "by_source": by_source,
        "by_urgency": by_urgency,
        "by_verification": by_verification,
        "by_response": by_response,
        "duplicates_linked": duplicates_linked,
        "pending_over_10m": pending_over_10m,
        "avg_verification_delay_min": round(sum(ver_delays) / len(ver_delays), 1) if ver_delays else 0.0,
        "avg_assignment_delay_min": round(sum(assign_delays) / len(assign_delays), 1) if assign_delays else 0.0,
        "avg_arrival_delay_min": round(sum(arrival_delays) / len(arrival_delays), 1) if arrival_delays else 0.0,
    }


def seed_region_into_sqlite(region_id="bengaluru"):
    region = INDIA_REGIONS.get(region_id, INDIA_REGIONS["bengaluru"])
    with transaction.atomic():
        Notification.objects.all().delete()
        ResponseLog.objects.all().delete()
        VehicleAlert.objects.all().delete()
        Incident.objects.all().delete()
        Ambulance.objects.all().delete()
        Hospital.objects.all().delete()
        CCTVCamera.objects.all().delete()

        AppSetting.objects.update_or_create(key="region_id", defaults={"value": region["id"]})

        cam_map = {}
        for cam_id, name, loc, lat, lng, road_type in region["cameras"]:
            cam_map[cam_id] = CCTVCamera.objects.create(
                camera_id=cam_id,
                name=name,
                location=loc,
                latitude=lat,
                longitude=lng,
                road_type=road_type,
                is_active=True,
            )

        amb_map = {}
        for amb_id, op, loc_name, lat, lng, avail in region["ambulances"]:
            amb_map[amb_id] = Ambulance.objects.create(
                ambulance_id=amb_id,
                operator_name=op,
                location_name=loc_name,
                latitude=lat,
                longitude=lng,
                availability=avail,
                response_status=avail,
                is_demo=True,
            )

        hosp_map = {}
        for h_id, name, loc, lat, lng, phone, facs in region["hospitals"]:
            hosp_map[h_id] = Hospital.objects.create(
                hospital_id=h_id,
                name=name,
                location=loc,
                latitude=lat,
                longitude=lng,
                contact_number=phone,
                available_facilities=facs,
                is_demo=True,
            )

        for (
            inc_id,
            src,
            loc,
            lat,
            lng,
            desc,
            cat,
            road_type,
            vehicles,
            impact,
            rep_name,
            rep_contact,
            cam_id,
            dev_id,
            ver_status,
            resp_status,
            amb_id,
            hosp_id,
            is_sim,
        ) in region["incidents"]:
            pred = predict_urgency(
                source=src,
                event_type=cat,
                impact_indicator=impact,
                vehicles_involved=vehicles,
                road_type=road_type,
                additional_info=desc,
            )
            inc = Incident.objects.create(
                incident_id=inc_id,
                source=src,
                location=loc,
                latitude=lat,
                longitude=lng,
                description=desc,
                category=cat,
                road_type=road_type,
                vehicles_involved=vehicles,
                impact_indicator=impact,
                reporter_name=rep_name,
                reporter_contact=rep_contact,
                camera=cam_map.get(cam_id) if cam_id else None,
                device_identifier=dev_id or "",
                ai_urgency_suggestion=pred["suggested_priority"],
                ai_confidence=pred["confidence"],
                ai_analysis_json=json.dumps(pred),
                verification_status=ver_status,
                response_status=resp_status,
                assigned_ambulance=amb_map.get(amb_id) if amb_id else None,
                selected_hospital=hosp_map.get(hosp_id) if hosp_id else None,
                is_simulated=is_sim,
                is_demo=True,
            )
            ResponseLog.objects.create(
                incident=inc,
                milestone="Alert received",
                notes=f"Seeded SQLite demo record for {region['label']}.",
            )
            if ver_status == "VERIFIED":
                ResponseLog.objects.create(
                    incident=inc, milestone="Incident verified", notes="Verified by coordinator."
                )
            if amb_id:
                ResponseLog.objects.create(
                    incident=inc, milestone="Ambulance assigned", notes=f"Assigned {amb_id}."
                )
            if resp_status == "AMBULANCE_EN_ROUTE":
                ResponseLog.objects.create(
                    incident=inc, milestone="Ambulance en route", notes="Simulated unit en route."
                )
            if resp_status == "ARRIVAL_RECORDED":
                ResponseLog.objects.create(
                    incident=inc, milestone="Arrival recorded", notes="Simulated arrival recorded."
                )

            if ver_status == "PENDING_VERIFICATION":
                _create_notification(
                    title=f"Pending Verification: {inc_id}",
                    message=f"{src.replace('_', ' ')} flagged near {loc}. Coordinator review needed.",
                    severity="WARNING" if pred["suggested_priority"] != "HIGH" else "HIGH",
                    recipient_role="COORDINATOR",
                    incident=inc,
                )
            elif amb_id:
                _create_notification(
                    title=f"Ambulance {amb_id} Assigned ({inc_id})",
                    message=f"Sample unit {amb_id} linked to {loc}.",
                    severity="INFO",
                    recipient_role="AMBULANCE",
                    incident=inc,
                )
    return region


def _get_active_region():
    setting = AppSetting.objects.filter(key="region_id").first()
    reg_id = setting.value if setting and setting.value in INDIA_REGIONS else "bengaluru"
    return INDIA_REGIONS[reg_id]


def _dashboard_payload():
    if not Incident.objects.exists() and not CCTVCamera.objects.exists():
        seed_region_into_sqlite("bengaluru")
    region = _get_active_region()
    incidents = list(
        Incident.objects.select_related(
            "camera", "assigned_ambulance", "selected_hospital", "duplicate_of"
        ).prefetch_related("response_logs", "duplicates")
    )
    ambulances = Ambulance.objects.prefetch_related("incidents").all()
    hospitals = Hospital.objects.all()
    cameras = CCTVCamera.objects.all()
    notifications = Notification.objects.select_related("incident").all()[:25]
    return {
        "region_id": region["id"],
        "center": region["center"],
        "regions": [
            {"id": r["id"], "label": r["label"], "state": r["state"], "center": r["center"]}
            for r in INDIA_REGIONS.values()
        ],
        "incidents": IncidentSerializer(
            incidents, many=True, context={"all_incidents": incidents}
        ).data,
        "ambulances": AmbulanceSerializer(ambulances, many=True).data,
        "hospitals": HospitalSerializer(hospitals, many=True).data,
        "cameras": CCTVCameraSerializer(cameras, many=True).data,
        "notifications": NotificationSerializer(notifications, many=True).data,
        "analytics": _compute_analytics(incidents),
        "ai_metrics": load_metrics(),
    }


@api_view(["GET"])
def auth_me(request):
    user = _resolve_user(request)
    admin_exists = User.objects.filter(role="ADMIN").exists()
    env_passcode_configured = bool(os.environ.get("RESQLINK_ADMIN_PASSCODE"))
    return Response(
        {
            "authenticated": user is not None,
            "user": UserPublicSerializer(user).data if user else None,
            "effective_role": user.role if user else "PUBLIC",
            "admin_claimed": admin_exists,
            "env_admin_passcode_configured": env_passcode_configured,
        }
    )


@api_view(["POST"])
def auth_bootstrap_admin(request):
    if User.objects.filter(role="ADMIN").exists():
        return Response(
            {"error": "An Administrator account is already configured. Please sign in."},
            status=status.HTTP_403_FORBIDDEN,
        )
    username = str(request.data.get("username") or "").strip()
    password = str(request.data.get("password") or "")
    full_name = str(request.data.get("full_name") or "System Administrator").strip()
    if len(username) < 3 or len(password) < 6:
        return Response(
            {"error": "Username (>= 3 chars) and password (>= 6 chars) are required."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if User.objects.filter(username=username).exists():
        return Response({"error": "Username already exists."}, status=status.HTTP_400_BAD_REQUEST)

    with transaction.atomic():
        user = User.objects.create_user(
            username=username,
            password=password,
            first_name=full_name,
            role="ADMIN",
            is_staff=True,
            is_superuser=True,
        )
    token = _issue_token(user)
    return Response(
        {"token": token, "user": UserPublicSerializer(user).data},
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
def auth_register(request):
    username = str(request.data.get("username") or "").strip()
    password = str(request.data.get("password") or "")
    full_name = str(request.data.get("full_name") or "").strip()
    phone = str(request.data.get("phone") or "").strip()
    if len(username) < 3 or len(password) < 6:
        return Response(
            {"error": "Username (>= 3 chars) and password (>= 6 chars) are required."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if User.objects.filter(username=username).exists():
        return Response({"error": "Username already exists."}, status=status.HTTP_400_BAD_REQUEST)
    # Self-registration is strictly restricted to PUBLIC role
    user = User.objects.create_user(
        username=username,
        password=password,
        first_name=full_name,
        phone=phone,
        role="PUBLIC",
    )
    token = _issue_token(user)
    return Response(
        {"token": token, "user": UserPublicSerializer(user).data},
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
def auth_login(request):
    username = str(request.data.get("username") or "").strip()
    password = str(request.data.get("password") or "")
    admin_passcode = str(request.data.get("admin_passcode") or "")

    configured_passcode = os.environ.get("RESQLINK_ADMIN_PASSCODE", "")
    if admin_passcode and configured_passcode:
        if hmac.compare_digest(admin_passcode, configured_passcode):
            admin_user, _ = User.objects.get_or_create(
                username="env_admin",
                defaults={"first_name": "Environment Admin", "role": "ADMIN", "is_staff": True},
            )
            if admin_user.role != "ADMIN":
                admin_user.role = "ADMIN"
                admin_user.save()
            return Response({"token": _issue_token(admin_user), "user": UserPublicSerializer(admin_user).data})
        return Response({"error": "Invalid admin passcode."}, status=status.HTTP_401_UNAUTHORIZED)

    user = authenticate(username=username, password=password)
    if user is None or not user.is_active:
        return Response({"error": "Invalid username or password."}, status=status.HTTP_401_UNAUTHORIZED)
    return Response({"token": _issue_token(user), "user": UserPublicSerializer(user).data})


@api_view(["POST"])
def auth_logout(request):
    auth_header = request.META.get("HTTP_AUTHORIZATION", "")
    if auth_header.startswith("Bearer "):
        token_key = auth_header[7:].strip()
        AuthToken.objects.filter(key=token_key).delete()
    return Response({"ok": True})


@api_view(["GET", "POST"])
def auth_users(request):
    _, err = _require_roles(request, ("ADMIN",))
    if err:
        return err

    if request.method == "GET":
        users = User.objects.order_by("role", "username")
        return Response({"users": UserPublicSerializer(users, many=True).data})

    username = str(request.data.get("username") or "").strip()
    password = str(request.data.get("password") or "")
    role = str(request.data.get("role") or "COORDINATOR").upper()
    full_name = str(request.data.get("full_name") or "").strip()
    phone = str(request.data.get("phone") or "").strip()

    if role not in ("PUBLIC", "COORDINATOR", "AMBULANCE", "ADMIN"):
        return Response({"error": "Invalid user role."}, status=status.HTTP_400_BAD_REQUEST)
    if len(username) < 3 or len(password) < 6:
        return Response(
            {"error": "Username (>= 3 chars) and password (>= 6 chars) are required."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if User.objects.filter(username=username).exists():
        return Response({"error": "Username already exists."}, status=status.HTTP_400_BAD_REQUEST)

    user = User.objects.create_user(
        username=username,
        password=password,
        first_name=full_name or username,
        phone=phone,
        role=role,
        is_staff=(role == "ADMIN"),
    )
    return Response(
        {"user": UserPublicSerializer(user).data},
        status=status.HTTP_201_CREATED,
    )


@api_view(["PATCH"])
def auth_user_detail(request, username):
    admin_user, err = _require_roles(request, ("ADMIN",))
    if err:
        return err
    target = get_object_or_404(User, username=username)
    next_role = request.data.get("role")
    if next_role:
        if next_role not in ("PUBLIC", "COORDINATOR", "AMBULANCE", "ADMIN"):
            return Response({"error": "Invalid user role."}, status=status.HTTP_400_BAD_REQUEST)
        target.role = next_role
        target.is_staff = next_role == "ADMIN"
    if "is_active" in request.data and target.username != admin_user.username:
        target.is_active = bool(request.data["is_active"])
    target.save()
    return Response({"user": UserPublicSerializer(target).data})


@api_view(["GET"])
def dashboard_overview(request):
    return Response(_dashboard_payload())


@api_view(["POST"])
def reset_demo_data(request):
    _, err = _require_roles(request, ("ADMIN",))
    if err:
        return err
    region_id = request.data.get("regionId") or request.data.get("region_id") or "bengaluru"
    seed_region_into_sqlite(region_id)
    return Response(_dashboard_payload())


@api_view(["POST"])
def submit_public_report(request):
    data = request.data
    if not str(data.get("location") or "").strip() or not str(data.get("description") or "").strip():
        return Response(
            {"error": "Accident location and description are required."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    region = _get_active_region()
    lat = _safe_float(data.get("latitude"), region["center"][0], -90.0, 90.0)
    lng = _safe_float(data.get("longitude"), region["center"][1], -180.0, 180.0)
    if lat is None or lng is None:
        return Response({"error": "Invalid GPS coordinates."}, status=status.HTTP_400_BAD_REQUEST)

    desc = str(data.get("description", "")).strip()
    vehicles = data.get("vehicles_involved")
    veh_int = None
    if vehicles not in (None, "", "unknown"):
        try:
            veh_int = int(vehicles)
        except (TypeError, ValueError):
            return Response({"error": "Invalid vehicles_involved number."}, status=status.HTTP_400_BAD_REQUEST)

    impact = data.get("impact_indicator")
    if not impact:
        low_desc = desc.lower()
        if "unconscious" in low_desc:
            impact = "UNCONSCIOUS_REPORTED"
        elif "trapped" in low_desc:
            impact = "TRAPPED_PERSONS"
        elif "injur" in low_desc or "hurt" in low_desc or "bleed" in low_desc:
            impact = "INJURY_REPORTED"
        else:
            impact = "UNKNOWN"

    pred = predict_urgency(
        source="PUBLIC_REPORT",
        event_type=data.get("category", "Road Collision"),
        impact_indicator=impact,
        vehicles_involved=veh_int,
        road_type=data.get("road_type", "INTERSECTION"),
        additional_info=desc,
    )

    inc_id = f"INC-{uuid.uuid4().hex[:5].upper()}"
    inc = Incident.objects.create(
        incident_id=inc_id,
        source="PUBLIC_REPORT",
        location=str(data["location"]).strip()[:180],
        latitude=lat,
        longitude=lng,
        description=desc,
        category=str(data.get("category") or "Road Collision")[:60],
        road_type=str(data.get("road_type") or "INTERSECTION")[:40],
        vehicles_involved=veh_int,
        impact_indicator=str(impact)[:60],
        reporter_name=(str(data.get("reporter_name") or "").strip() or "Anonymous Public Reporter")[:100],
        reporter_contact=str(data.get("contact_number") or "").strip()[:40],
        evidence_image=request.FILES.get("image"),
        evidence_image_name=str(data.get("evidence_image_name") or "")[:160],
        evidence_image_data=_safe_image_data(data.get("evidence_image_url")),
        ai_urgency_suggestion=pred["suggested_priority"],
        ai_confidence=pred["confidence"],
        ai_analysis_json=json.dumps(pred),
        verification_status="PENDING_VERIFICATION",
        response_status="ALERT_RECEIVED",
        is_simulated=False,
        is_demo=True,
    )
    ResponseLog.objects.create(
        incident=inc,
        actor=_resolve_user(request),
        milestone="Alert received",
        notes="Submitted via Public Accident Reporting page (contact masked from public view).",
    )
    _create_notification(
        title=f"New Public Report: {inc_id}",
        message=f"Reported at {inc.location}. Suggested urgency: {pred['suggested_priority']}.",
        severity="HIGH" if pred["suggested_priority"] == "HIGH" else "WARNING",
        recipient_role="COORDINATOR",
        incident=inc,
    )
    return Response({"created_id": inc_id, **_dashboard_payload()}, status=status.HTTP_201_CREATED)


@api_view(["POST"])
def simulate_vehicle_alert(request):
    user, err = _require_roles(request, ("COORDINATOR", "AMBULANCE", "ADMIN"))
    if err:
        return err

    data = request.data
    region = _get_active_region()
    lat = _safe_float(data.get("latitude"), region["center"][0], -90.0, 90.0)
    lng = _safe_float(data.get("longitude"), region["center"][1], -180.0, 180.0)
    if lat is None or lng is None:
        return Response({"error": "Invalid coordinates."}, status=status.HTTP_400_BAD_REQUEST)

    device_id = str(data.get("device_identifier") or "").strip() or f"DEMO-VEH-{uuid.uuid4().hex[:3].upper()}"
    impact_info = (
        str(data.get("impact_event_info") or "").strip()
        or "Simulated 6.8G collision impact & airbag trigger"
    )
    impact_code = "HIGH_G_AIRBAG" if ("airbag" in impact_info.lower() or "g" in impact_info.lower()) else "MODERATE_G"
    vehicles = data.get("vehicles_involved")
    veh_int = int(vehicles) if vehicles not in (None, "", "unknown") else 1

    pred = predict_urgency(
        source="VEHICLE_ALERT",
        event_type="Vehicle Crash Telemetry",
        impact_indicator=impact_code,
        vehicles_involved=veh_int,
        road_type=data.get("road_type", "HIGHWAY"),
        additional_info=impact_info,
    )

    inc_id = f"INC-{uuid.uuid4().hex[:5].upper()}"
    inc = Incident.objects.create(
        incident_id=inc_id,
        source="VEHICLE_ALERT",
        location=str(data.get("location") or "").strip() or f"Simulated Vehicle Pin ({lat:.4f}, {lng:.4f})",
        latitude=lat,
        longitude=lng,
        description=f"[SIMULATED] {impact_info} · Demo ID: {device_id}",
        category="Vehicle Crash Telemetry",
        road_type=data.get("road_type", "HIGHWAY"),
        vehicles_involved=veh_int,
        impact_indicator=impact_code,
        reporter_name=f"Device {device_id}",
        device_identifier=device_id,
        ai_urgency_suggestion=pred["suggested_priority"],
        ai_confidence=pred["confidence"],
        ai_analysis_json=json.dumps(pred),
        verification_status="PENDING_VERIFICATION",
        response_status="ALERT_RECEIVED",
        is_simulated=True,
        is_demo=True,
    )
    VehicleAlert.objects.create(
        alert_id=f"VAL-{uuid.uuid4().hex[:6].upper()}",
        device_identifier=device_id,
        latitude=lat,
        longitude=lng,
        impact_event_info=impact_info[:180],
        incident=inc,
    )
    ResponseLog.objects.create(
        incident=inc,
        actor=user,
        milestone="Alert received",
        notes=f"SIMULATED vehicle/mobile crash alert transmitted from {device_id}.",
    )
    _create_notification(
        title=f"Simulated Vehicle Alert: {inc_id}",
        message=f"Device {device_id} triggered telemetry alert near {inc.location}.",
        severity="HIGH" if pred["suggested_priority"] == "HIGH" else "WARNING",
        recipient_role="COORDINATOR",
        incident=inc,
    )
    return Response({"created_id": inc_id, **_dashboard_payload()}, status=status.HTTP_201_CREATED)


@api_view(["POST"])
def run_cctv_detection(request):
    user, err = _require_roles(request, ("COORDINATOR", "ADMIN"))
    if err:
        return err

    camera_id = request.data.get("camera_id")
    cam = CCTVCamera.objects.filter(camera_id=camera_id).first() or CCTVCamera.objects.first()
    video_file = request.FILES.get("video")
    detection = analyze_sample_video(video_file) if video_file else None

    vehicles_tracked = request.data.get("vehicles_tracked")
    if vehicles_tracked is None and detection:
        vehicles_tracked = detection.get("vehicles_tracked", 2)
    veh_int = int(vehicles_tracked) if vehicles_tracked not in (None, "") else 2

    if detection and not detection.get("suspected_event", True):
        return Response({"created_id": None, "detection": detection, **_dashboard_payload()})

    summary = str(request.data.get("detection_summary") or "").strip()
    video_name = str(request.data.get("video_name") or (video_file.name if video_file else "prerecorded sample footage"))
    if not summary:
        summary = (
            f"Suspected visual event detected on {video_name} "
            f"({cam.camera_id if cam else 'CAM-DEMO'}). Requires coordinator verification; visual frame analysis cannot confirm injury."
        )

    pred = predict_urgency(
        source="CCTV_ALERT",
        event_type="Visual Stoppage Flag",
        impact_indicator="UNKNOWN",
        vehicles_involved=veh_int,
        road_type=cam.road_type if cam else "INTERSECTION",
        additional_info=summary,
    )

    inc_id = f"INC-{uuid.uuid4().hex[:5].upper()}"
    inc = Incident.objects.create(
        incident_id=inc_id,
        source="CCTV_ALERT",
        location=cam.location if cam else "Registered Demo Camera",
        latitude=cam.latitude if cam else 12.9716,
        longitude=cam.longitude if cam else 77.5946,
        description=summary,
        category="CCTV Suspected Collision",
        road_type=cam.road_type if cam else "INTERSECTION",
        vehicles_involved=veh_int,
        impact_indicator="UNKNOWN",
        reporter_name=f"CCTV {cam.camera_id}" if cam else "CCTV Demo",
        camera=cam,
        ai_urgency_suggestion=pred["suggested_priority"],
        ai_confidence=pred["confidence"],
        ai_analysis_json=json.dumps(pred),
        verification_status="PENDING_VERIFICATION",
        response_status="ALERT_RECEIVED",
        is_simulated=True,
        is_demo=True,
    )
    ResponseLog.objects.create(
        incident=inc,
        actor=user,
        milestone="Alert received",
        notes=f"Suspected visual event flagged at {cam.camera_id if cam else 'CAM-DEMO'}.",
    )
    _create_notification(
        title=f"CCTV Visual Event Flagged: {inc_id}",
        message=f"Camera {cam.camera_id if cam else 'DEMO'} at {inc.location} requires verification.",
        severity="WARNING",
        recipient_role="COORDINATOR",
        incident=inc,
    )
    return Response(
        {"created_id": inc_id, "detection": detection, **_dashboard_payload()},
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
def verify_incident(request, incident_id):
    user, err = _require_roles(request, ("COORDINATOR", "ADMIN"))
    if err:
        return err

    inc = get_object_or_404(Incident, incident_id=incident_id)
    decision = request.data.get("decision")
    if decision not in ("VERIFIED", "REJECTED", "NEEDS_REVIEW"):
        return Response({"error": "Invalid verification decision."}, status=400)

    inc.verification_status = decision
    urgency_override = request.data.get("urgency_override")
    if urgency_override in ("HIGH", "MEDIUM", "LOW"):
        inc.coordinator_urgency_override = urgency_override

    notes = str(request.data.get("notes") or "").strip()
    if decision == "VERIFIED":
        inc.response_status = "INCIDENT_VERIFIED"
        ResponseLog.objects.create(
            incident=inc,
            actor=user,
            milestone="Incident reviewed",
            notes=notes or f"Reviewed by {user.username} ({user.role}).",
        )
        ResponseLog.objects.create(
            incident=inc,
            actor=user,
            milestone="Incident verified",
            notes=(
                f"Verified by {user.username}; urgency set to {urgency_override}."
                if urgency_override
                else f"Verified by {user.username} for emergency coordination."
            ),
        )
        _create_notification(
            title=f"Incident Verified: {inc.incident_id}",
            message=f"Verified by {user.username}. Ready for sample ambulance coordination.",
            severity="HIGH" if (urgency_override or inc.ai_urgency_suggestion) == "HIGH" else "INFO",
            recipient_role="AMBULANCE",
            incident=inc,
        )
    elif decision == "NEEDS_REVIEW":
        inc.response_status = "INCIDENT_REVIEWED"
        ResponseLog.objects.create(
            incident=inc,
            actor=user,
            milestone="Incident reviewed",
            notes=notes or f"Flagged for further review by {user.username}.",
        )
        _create_notification(
            title=f"Needs Further Review: {inc.incident_id}",
            message=notes or f"{inc.incident_id} flagged for follow-up review.",
            severity="WARNING",
            recipient_role="COORDINATOR",
            incident=inc,
        )
    else:
        inc.response_status = "INCIDENT_REVIEWED"
        ResponseLog.objects.create(
            incident=inc,
            actor=user,
            milestone="Incident reviewed",
            notes=notes or f"Marked as false alert / rejected by {user.username}.",
        )
    inc.save()
    return Response(_dashboard_payload())


@api_view(["POST"])
def link_duplicate_incident(request, incident_id):
    user, err = _require_roles(request, ("COORDINATOR", "ADMIN"))
    if err:
        return err

    inc = get_object_or_404(Incident, incident_id=incident_id)
    primary_id = str(request.data.get("duplicate_of_id") or "").strip()

    if not primary_id:
        inc.duplicate_of = None
        inc.save()
        ResponseLog.objects.create(
            incident=inc,
            actor=user,
            milestone="Incident reviewed",
            notes=f"Duplicate link cleared by {user.username}.",
        )
        return Response(_dashboard_payload())

    if primary_id == inc.incident_id:
        return Response({"error": "Cannot link an incident as a duplicate of itself."}, status=400)

    primary = get_object_or_404(Incident, incident_id=primary_id)
    inc.duplicate_of = primary
    inc.verification_status = "REJECTED"
    inc.response_status = "INCIDENT_REVIEWED"
    inc.save()

    ResponseLog.objects.create(
        incident=inc,
        actor=user,
        milestone="Incident reviewed",
        notes=f"Linked as duplicate of {primary.incident_id} by {user.username}.",
    )
    ResponseLog.objects.create(
        incident=primary,
        actor=user,
        milestone="Incident reviewed",
        notes=f"Duplicate report {inc.incident_id} ({inc.source}) merged into {primary.incident_id}.",
    )
    _create_notification(
        title=f"Duplicate Linked: {inc.incident_id} -> {primary.incident_id}",
        message=f"Coordinator linked {inc.incident_id} as a duplicate of {primary.incident_id}.",
        severity="INFO",
        recipient_role="COORDINATOR",
        incident=primary,
    )
    return Response(_dashboard_payload())


@api_view(["POST"])
def assign_ambulance_and_update_status(request, incident_id):
    amb_id = request.data.get("ambulance_id")
    hosp_id = request.data.get("hospital_id")
    new_status = request.data.get("response_status")

    # Coordinators/Admins can assign resources & update all statuses; Ambulance personnel can advance En route / Arrival
    allowed = (
        ("COORDINATOR", "AMBULANCE", "ADMIN")
        if (not amb_id and not hosp_id and new_status in ("AMBULANCE_EN_ROUTE", "ARRIVAL_RECORDED"))
        else ("COORDINATOR", "ADMIN")
    )
    user, err = _require_roles(request, allowed)
    if err:
        return err

    inc = get_object_or_404(Incident, incident_id=incident_id)

    if amb_id:
        amb = get_object_or_404(Ambulance, ambulance_id=amb_id)
        if inc.assigned_ambulance and inc.assigned_ambulance.ambulance_id != amb_id:
            prev = inc.assigned_ambulance
            prev.availability = "Available"
            prev.response_status = "Available"
            prev.save()
        amb.availability = "Assigned"
        amb.response_status = "Assigned"
        amb.save()
        inc.assigned_ambulance = amb
        inc.response_status = "AMBULANCE_ASSIGNED"
        ResponseLog.objects.create(
            incident=inc,
            actor=user,
            milestone="Ambulance assigned",
            notes=f"Sample ambulance {amb.ambulance_id} assigned by {user.username} (demo simulation only).",
        )
        _create_notification(
            title=f"Ambulance Assigned: {amb.ambulance_id} -> {inc.incident_id}",
            message=f"{amb.ambulance_id} assigned to {inc.location} by {user.username}.",
            severity="HIGH",
            recipient_role="AMBULANCE",
            incident=inc,
        )

    if hosp_id:
        hosp = get_object_or_404(Hospital, hospital_id=hosp_id)
        inc.selected_hospital = hosp

    milestone_map = {
        "ALERT_RECEIVED": ("Alert received", None),
        "INCIDENT_REVIEWED": ("Incident reviewed", None),
        "INCIDENT_VERIFIED": ("Incident verified", None),
        "AMBULANCE_ASSIGNED": ("Ambulance assigned", "Assigned"),
        "AMBULANCE_EN_ROUTE": ("Ambulance en route", "En route"),
        "ARRIVAL_RECORDED": ("Arrival recorded", "Arrived"),
    }

    if new_status in milestone_map:
        inc.response_status = new_status
        label, amb_status = milestone_map[new_status]
        if inc.assigned_ambulance and amb_status:
            amb = inc.assigned_ambulance
            amb.availability = amb_status
            amb.response_status = amb_status
            if new_status == "AMBULANCE_EN_ROUTE":
                amb.latitude = round((amb.latitude + inc.latitude) / 2, 5)
                amb.longitude = round((amb.longitude + inc.longitude) / 2, 5)
            elif new_status == "ARRIVAL_RECORDED":
                amb.latitude = inc.latitude
                amb.longitude = inc.longitude
            amb.save()
        if not inc.response_logs.filter(milestone=label).exists():
            ResponseLog.objects.create(
                incident=inc,
                actor=user,
                milestone=label,
                notes=f"Status updated to {label} by {user.username} (demo simulation).",
            )
        _create_notification(
            title=f"Timeline Update ({inc.incident_id}): {label}",
            message=f"{inc.location} updated to '{label}' by {user.username}.",
            severity="INFO",
            recipient_role="ALL",
            incident=inc,
        )

    inc.save()
    return Response(_dashboard_payload())


@api_view(["POST"])
def update_ambulance_status(request, ambulance_id):
    user, err = _require_roles(request, ("AMBULANCE", "COORDINATOR", "ADMIN"))
    if err:
        return err

    amb = get_object_or_404(Ambulance, ambulance_id=ambulance_id)
    availability = request.data.get("availability")
    if availability not in ("Available", "Assigned", "En route", "Arrived"):
        return Response({"error": "Invalid availability value."}, status=400)
    amb.availability = availability
    amb.response_status = availability
    amb.save()
    if availability == "Available":
        Incident.objects.filter(assigned_ambulance=amb).update(assigned_ambulance=None)
    _create_notification(
        title=f"Fleet Status: {amb.ambulance_id} is {availability}",
        message=f"Updated by {user.username} ({user.role}).",
        severity="INFO",
        recipient_role="COORDINATOR",
    )
    return Response(_dashboard_payload())


@api_view(["POST"])
def predict_ai_urgency(request):
    data = request.data
    vehicles = data.get("vehicles_involved")
    veh_int = None
    if vehicles not in (None, "", "unknown"):
        try:
            veh_int = int(vehicles)
            if veh_int <= 0 or veh_int > 100:
                return Response({"error": "vehicles_involved must be between 1 and 100."}, status=400)
        except (TypeError, ValueError):
            return Response({"error": "vehicles_involved must be an integer or blank."}, status=400)

    result = predict_urgency(
        source=data.get("source", "PUBLIC_REPORT"),
        event_type=data.get("event_type", "Road Collision"),
        impact_indicator=data.get("impact_indicator", "UNKNOWN"),
        vehicles_involved=veh_int,
        road_type=data.get("road_type", "INTERSECTION"),
        additional_info=data.get("additional_info", ""),
    )
    return Response(result)


@api_view(["GET"])
def nearby_hospitals(request, incident_id):
    inc = get_object_or_404(Incident, incident_id=incident_id)
    hospitals = list(Hospital.objects.all())
    return Response(_compute_hospital_recommendations(inc, hospitals))


@api_view(["GET"])
def list_notifications(request):
    items = Notification.objects.select_related("incident").all()[:30]
    return Response({"notifications": NotificationSerializer(items, many=True).data})


@api_view(["POST"])
def mark_notification_read(request, notification_id):
    _, err = _require_roles(request, ("COORDINATOR", "AMBULANCE", "ADMIN"))
    if err:
        return err
    item = get_object_or_404(Notification, notification_id=notification_id)
    item.is_read = True
    item.save()
    return Response(_dashboard_payload())


@api_view(["POST"])
def mark_all_notifications_read(request):
    _, err = _require_roles(request, ("COORDINATOR", "AMBULANCE", "ADMIN"))
    if err:
        return err
    Notification.objects.filter(is_read=False).update(is_read=True)
    return Response(_dashboard_payload())

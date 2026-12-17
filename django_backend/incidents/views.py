import json
import math
import uuid
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response

from ml_pipeline.cctv_detector import analyze_sample_video
from ml_pipeline.train_urgency_model import load_metrics, predict_urgency
from .models import (
    Ambulance,
    AppSetting,
    CCTVCamera,
    Hospital,
    Incident,
    ResponseLog,
    VehicleAlert,
)
from .regions import INDIA_REGIONS
from .serializers import (
    AmbulanceSerializer,
    CCTVCameraSerializer,
    HospitalSerializer,
    IncidentSerializer,
)


def _haversine_km(lat1, lng1, lat2, lng2):
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


def seed_region_into_sqlite(region_id="bengaluru"):
    region = INDIA_REGIONS.get(region_id, INDIA_REGIONS["bengaluru"])
    with transaction.atomic():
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
    return region


def _get_active_region():
    setting = AppSetting.objects.filter(key="region_id").first()
    reg_id = setting.value if setting and setting.value in INDIA_REGIONS else "bengaluru"
    return INDIA_REGIONS[reg_id]


def _dashboard_payload():
    if not Incident.objects.exists() and not CCTVCamera.objects.exists():
        seed_region_into_sqlite("bengaluru")
    region = _get_active_region()
    incidents = Incident.objects.select_related(
        "camera", "assigned_ambulance", "selected_hospital"
    ).prefetch_related("response_logs")
    ambulances = Ambulance.objects.prefetch_related("incidents").all()
    hospitals = Hospital.objects.all()
    cameras = CCTVCamera.objects.all()
    return {
        "region_id": region["id"],
        "center": region["center"],
        "regions": [
            {"id": r["id"], "label": r["label"], "state": r["state"], "center": r["center"]}
            for r in INDIA_REGIONS.values()
        ],
        "incidents": IncidentSerializer(incidents, many=True).data,
        "ambulances": AmbulanceSerializer(ambulances, many=True).data,
        "hospitals": HospitalSerializer(hospitals, many=True).data,
        "cameras": CCTVCameraSerializer(cameras, many=True).data,
        "ai_metrics": load_metrics(),
    }


@api_view(["GET"])
def dashboard_overview(request):
    return Response(_dashboard_payload())


@api_view(["POST"])
def reset_demo_data(request):
    region_id = request.data.get("regionId") or request.data.get("region_id") or "bengaluru"
    seed_region_into_sqlite(region_id)
    return Response(_dashboard_payload())


@api_view(["POST"])
def submit_public_report(request):
    data = request.data
    if not data.get("location") or not data.get("description"):
        return Response(
            {"error": "Accident location and description are required."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    region = _get_active_region()
    desc = str(data.get("description", "")).strip()
    vehicles = data.get("vehicles_involved")
    veh_int = int(vehicles) if vehicles not in (None, "", "unknown") else None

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
        location=str(data["location"]).strip(),
        latitude=float(data.get("latitude") or region["center"][0]),
        longitude=float(data.get("longitude") or region["center"][1]),
        description=desc,
        category=data.get("category", "Road Collision"),
        road_type=data.get("road_type", "INTERSECTION"),
        vehicles_involved=veh_int,
        impact_indicator=impact,
        reporter_name=str(data.get("reporter_name") or "").strip() or "Anonymous Public Reporter",
        reporter_contact=str(data.get("contact_number") or "").strip(),
        evidence_image=request.FILES.get("image"),
        evidence_image_name=str(data.get("evidence_image_name") or ""),
        evidence_image_data=str(data.get("evidence_image_url") or ""),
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
        milestone="Alert received",
        notes="Submitted via Public Accident Reporting page (contact masked from public view).",
    )
    return Response({"created_id": inc_id, **_dashboard_payload()}, status=status.HTTP_201_CREATED)


@api_view(["POST"])
def simulate_vehicle_alert(request):
    data = request.data
    region = _get_active_region()
    lat = float(data.get("latitude") or region["center"][0])
    lng = float(data.get("longitude") or region["center"][1])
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
        impact_event_info=impact_info,
        incident=inc,
    )
    ResponseLog.objects.create(
        incident=inc,
        milestone="Alert received",
        notes=f"SIMULATED vehicle/mobile crash alert transmitted from {device_id}.",
    )
    return Response({"created_id": inc_id, **_dashboard_payload()}, status=status.HTTP_201_CREATED)


@api_view(["POST"])
def run_cctv_detection(request):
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
    video_name = str(request.data.get("video_name") or "prerecorded sample footage")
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
        milestone="Alert received",
        notes=f"Suspected visual event flagged at {cam.camera_id if cam else 'CAM-DEMO'}.",
    )
    return Response(
        {"created_id": inc_id, "detection": detection, **_dashboard_payload()},
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
def verify_incident(request, incident_id):
    inc = get_object_or_404(Incident, incident_id=incident_id)
    decision = request.data.get("decision")
    if decision not in ("VERIFIED", "REJECTED"):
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
            milestone="Incident reviewed",
            notes=notes or "Reviewed by authorized coordinator.",
        )
        ResponseLog.objects.create(
            incident=inc,
            milestone="Incident verified",
            notes=(
                f"Verified; coordinator set urgency to {urgency_override}."
                if urgency_override
                else "Verified for emergency coordination."
            ),
        )
    else:
        inc.response_status = "INCIDENT_REVIEWED"
        ResponseLog.objects.create(
            incident=inc,
            milestone="Incident reviewed",
            notes=notes or "Marked as false alert / rejected by coordinator.",
        )
    inc.save()
    return Response(_dashboard_payload())


@api_view(["POST"])
def assign_ambulance_and_update_status(request, incident_id):
    inc = get_object_or_404(Incident, incident_id=incident_id)
    amb_id = request.data.get("ambulance_id")
    hosp_id = request.data.get("hospital_id")
    new_status = request.data.get("response_status")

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
            milestone="Ambulance assigned",
            notes=f"Sample ambulance {amb.ambulance_id} assigned (demo simulation only).",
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
                milestone=label,
                notes=f"Simulated status updated to {label}.",
            )

    inc.save()
    return Response(_dashboard_payload())


@api_view(["POST"])
def update_ambulance_status(request, ambulance_id):
    amb = get_object_or_404(Ambulance, ambulance_id=ambulance_id)
    availability = request.data.get("availability")
    if availability not in ("Available", "Assigned", "En route", "Arrived"):
        return Response({"error": "Invalid availability value."}, status=400)
    amb.availability = availability
    amb.response_status = availability
    amb.save()
    if availability == "Available":
        Incident.objects.filter(assigned_ambulance=amb).update(assigned_ambulance=None)
    return Response(_dashboard_payload())


@api_view(["POST"])
def predict_ai_urgency(request):
    data = request.data
    vehicles = data.get("vehicles_involved")
    veh_int = int(vehicles) if vehicles not in (None, "", "unknown") else None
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
    results = []
    for h in Hospital.objects.all():
        results.append(
            {
                **HospitalSerializer(h).data,
                "distance_km": _haversine_km(inc.latitude, inc.longitude, h.latitude, h.longitude),
                "disclaimer": "Sample facility directory only; not live bed or ED availability.",
            }
        )
    results.sort(key=lambda x: x["distance_km"])
    return Response(results)

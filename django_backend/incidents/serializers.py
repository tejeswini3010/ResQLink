import json
import math
import re
from rest_framework import serializers
from .models import (
    Ambulance,
    CCTVCamera,
    Hospital,
    Incident,
    Notification,
    ResponseLog,
    User,
    VehicleAlert,
)


def haversine_km(lat1, lng1, lat2, lng2):
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


def _tokenize(text):
    return set(w for w in re.findall(r"[a-z0-9]{3,}", (text or "").lower()))


def compute_possible_duplicates(target, all_incidents):
    matches = []
    target_tokens = _tokenize(f"{target.location} {target.description} {target.category}")
    for other in all_incidents:
        if other.incident_id == target.incident_id:
            continue
        if other.verification_status == "REJECTED":
            continue
        dist_km = haversine_km(target.latitude, target.longitude, other.latitude, other.longitude)
        time_diff_min = abs((target.timestamp - other.timestamp).total_seconds()) / 60.0
        if dist_km > 0.85 or time_diff_min > 90:
            continue
        other_tokens = _tokenize(f"{other.location} {other.description} {other.category}")
        union = target_tokens | other_tokens
        text_sim = len(target_tokens & other_tokens) / len(union) if union else 0.0

        dist_score = max(0.0, 1.0 - (dist_km / 0.85))
        time_score = max(0.0, 1.0 - (time_diff_min / 90.0))
        score = round(dist_score * 0.50 + time_score * 0.25 + text_sim * 0.25, 2)
        if score >= 0.45:
            reasons = [f"{dist_km} km apart", f"{round(time_diff_min)} min apart"]
            if text_sim >= 0.2:
                reasons.append("overlapping corridor/incident details")
            matches.append(
                {
                    "incident_id": other.incident_id,
                    "source": other.source,
                    "location": other.location,
                    "verification_status": other.verification_status,
                    "distance_km": dist_km,
                    "time_diff_min": round(time_diff_min),
                    "similarity_score": score,
                    "reason": ", ".join(reasons),
                }
            )
    matches.sort(key=lambda item: item["similarity_score"], reverse=True)
    return matches[:3]


class UserPublicSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["username", "first_name", "email", "role", "phone", "is_active"]


class CCTVCameraSerializer(serializers.ModelSerializer):
    class Meta:
        model = CCTVCamera
        fields = "__all__"


class HospitalSerializer(serializers.ModelSerializer):
    available_facilities = serializers.SerializerMethodField()

    class Meta:
        model = Hospital
        fields = [
            "hospital_id",
            "name",
            "location",
            "latitude",
            "longitude",
            "contact_number",
            "available_facilities",
            "is_demo",
            "last_updated",
        ]

    def get_available_facilities(self, obj):
        if not obj.available_facilities:
            return []
        return [item.strip() for item in obj.available_facilities.split(",") if item.strip()]


class AmbulanceSerializer(serializers.ModelSerializer):
    assigned_incident_id = serializers.SerializerMethodField()

    class Meta:
        model = Ambulance
        fields = [
            "ambulance_id",
            "operator_name",
            "location_name",
            "latitude",
            "longitude",
            "availability",
            "assigned_incident_id",
            "response_status",
            "is_demo",
            "last_updated",
        ]

    def get_assigned_incident_id(self, obj):
        active = obj.incidents.order_by("-timestamp").first()
        return active.incident_id if active else None


class ResponseLogSerializer(serializers.ModelSerializer):
    id = serializers.SerializerMethodField()

    class Meta:
        model = ResponseLog
        fields = ["id", "milestone", "notes", "created_at"]

    def get_id(self, obj):
        return f"LOG-{obj.pk}"


class NotificationSerializer(serializers.ModelSerializer):
    incident_id = serializers.SerializerMethodField()

    class Meta:
        model = Notification
        fields = [
            "notification_id",
            "recipient_role",
            "incident_id",
            "title",
            "message",
            "severity",
            "is_read",
            "created_at",
        ]

    def get_incident_id(self, obj):
        return obj.incident.incident_id if obj.incident else None


class VehicleAlertSerializer(serializers.ModelSerializer):
    class Meta:
        model = VehicleAlert
        fields = "__all__"


class IncidentSerializer(serializers.ModelSerializer):
    response_logs = ResponseLogSerializer(many=True, read_only=True)
    reporter_contact_masked = serializers.SerializerMethodField()
    camera_id = serializers.SerializerMethodField()
    assigned_ambulance_id = serializers.SerializerMethodField()
    selected_hospital_id = serializers.SerializerMethodField()
    duplicate_of_id = serializers.SerializerMethodField()
    linked_duplicate_ids = serializers.SerializerMethodField()
    possible_duplicates = serializers.SerializerMethodField()
    evidence_image_url = serializers.SerializerMethodField()
    ai_analysis = serializers.SerializerMethodField()

    class Meta:
        model = Incident
        fields = [
            "incident_id",
            "source",
            "location",
            "latitude",
            "longitude",
            "description",
            "category",
            "road_type",
            "vehicles_involved",
            "impact_indicator",
            "reporter_name",
            "reporter_contact_masked",
            "evidence_image_name",
            "evidence_image_url",
            "camera_id",
            "device_identifier",
            "ai_urgency_suggestion",
            "ai_analysis",
            "coordinator_urgency_override",
            "verification_status",
            "response_status",
            "assigned_ambulance_id",
            "selected_hospital_id",
            "duplicate_of_id",
            "linked_duplicate_ids",
            "possible_duplicates",
            "is_simulated",
            "is_demo",
            "timestamp",
            "response_logs",
        ]

    def get_reporter_contact_masked(self, obj):
        return "[Protected]" if obj.reporter_contact else ""

    def get_camera_id(self, obj):
        return obj.camera.camera_id if obj.camera else None

    def get_assigned_ambulance_id(self, obj):
        return obj.assigned_ambulance.ambulance_id if obj.assigned_ambulance else None

    def get_selected_hospital_id(self, obj):
        return obj.selected_hospital.hospital_id if obj.selected_hospital else None

    def get_duplicate_of_id(self, obj):
        return obj.duplicate_of.incident_id if obj.duplicate_of else None

    def get_linked_duplicate_ids(self, obj):
        return [d.incident_id for d in obj.duplicates.all()]

    def get_possible_duplicates(self, obj):
        all_incidents = self.context.get("all_incidents", [])
        if not all_incidents:
            return []
        return compute_possible_duplicates(obj, all_incidents)

    def get_evidence_image_url(self, obj):
        if obj.evidence_image:
            return obj.evidence_image.url
        return obj.evidence_image_data or None

    def get_ai_analysis(self, obj):
        try:
            parsed = json.loads(obj.ai_analysis_json or "{}")
            if parsed and "suggested_priority" in parsed:
                return parsed
        except Exception:
            pass
        return {
            "suggested_priority": obj.ai_urgency_suggestion,
            "confidence": obj.ai_confidence,
            "decision_tree_priority": obj.ai_urgency_suggestion,
            "random_forest_priority": obj.ai_urgency_suggestion,
            "probabilities": {"HIGH": 0.34, "MEDIUM": 0.33, "LOW": 0.33},
            "missing_fields": [],
            "factors": [f"Source channel: {obj.source}", f"Road type: {obj.road_type}"],
            "safeguard_note": "Decision support only; human verification required.",
        }

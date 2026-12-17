import json
from rest_framework import serializers
from .models import Ambulance, CCTVCamera, Hospital, Incident, ResponseLog, VehicleAlert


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

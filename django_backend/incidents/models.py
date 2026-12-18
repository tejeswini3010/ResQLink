from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    ROLE_CHOICES = [
        ("PUBLIC", "Public User"),
        ("COORDINATOR", "Emergency Coordinator"),
        ("AMBULANCE", "Ambulance Personnel"),
        ("ADMIN", "System Admin"),
    ]
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default="PUBLIC")
    phone = models.CharField(max_length=24, blank=True)


class AuthToken(models.Model):
    key = models.CharField(max_length=80, unique=True)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="auth_tokens")
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()

    def __str__(self):
        return f"Token({self.user.username}, {self.user.role})"


class AppSetting(models.Model):
    key = models.CharField(max_length=60, unique=True)
    value = models.TextField(default="")

    def __str__(self):
        return f"{self.key}={self.value}"


class CCTVCamera(models.Model):
    camera_id = models.CharField(max_length=40, unique=True)
    name = models.CharField(max_length=120)
    location = models.CharField(max_length=160)
    latitude = models.FloatField()
    longitude = models.FloatField()
    road_type = models.CharField(max_length=40, default="INTERSECTION")
    is_active = models.BooleanField(default=True)
    registered_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.camera_id} - {self.location}"


class Hospital(models.Model):
    hospital_id = models.CharField(max_length=40, unique=True)
    name = models.CharField(max_length=160)
    location = models.CharField(max_length=180)
    latitude = models.FloatField()
    longitude = models.FloatField()
    contact_number = models.CharField(max_length=40, blank=True)
    available_facilities = models.TextField(
        help_text="Comma-separated listed emergency facilities (not live bed availability)"
    )
    is_demo = models.BooleanField(default=True)
    last_updated = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name


class Ambulance(models.Model):
    AVAILABILITY_CHOICES = [
        ("Available", "Available"),
        ("Assigned", "Assigned"),
        ("En route", "En route"),
        ("Arrived", "Arrived"),
    ]
    ambulance_id = models.CharField(max_length=40, unique=True)
    operator_name = models.CharField(max_length=120)
    location_name = models.CharField(max_length=140)
    latitude = models.FloatField()
    longitude = models.FloatField()
    availability = models.CharField(
        max_length=20, choices=AVAILABILITY_CHOICES, default="Available"
    )
    response_status = models.CharField(max_length=30, default="Available")
    is_demo = models.BooleanField(default=True)
    last_updated = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.ambulance_id} ({self.availability})"


class Incident(models.Model):
    SOURCE_CHOICES = [
        ("CCTV_ALERT", "AI CCTV Detection"),
        ("VEHICLE_ALERT", "Simulated Vehicle/Mobile Crash Alert"),
        ("PUBLIC_REPORT", "Public Accident Report"),
    ]
    VERIFICATION_CHOICES = [
        ("PENDING_VERIFICATION", "Pending Verification"),
        ("NEEDS_REVIEW", "Needs Further Review"),
        ("VERIFIED", "Verified"),
        ("REJECTED", "Rejected"),
    ]
    RESPONSE_CHOICES = [
        ("ALERT_RECEIVED", "Alert received"),
        ("INCIDENT_REVIEWED", "Incident reviewed"),
        ("INCIDENT_VERIFIED", "Incident verified"),
        ("AMBULANCE_ASSIGNED", "Ambulance assigned"),
        ("AMBULANCE_EN_ROUTE", "Ambulance en route"),
        ("ARRIVAL_RECORDED", "Arrival recorded"),
    ]
    URGENCY_CHOICES = [
        ("HIGH", "HIGH"),
        ("MEDIUM", "MEDIUM"),
        ("LOW", "LOW"),
    ]

    incident_id = models.CharField(max_length=40, unique=True)
    source = models.CharField(max_length=24, choices=SOURCE_CHOICES)
    location = models.CharField(max_length=180)
    latitude = models.FloatField()
    longitude = models.FloatField()
    description = models.TextField()
    category = models.CharField(max_length=60, default="Road Collision")
    road_type = models.CharField(max_length=40, default="INTERSECTION")
    vehicles_involved = models.IntegerField(null=True, blank=True)
    impact_indicator = models.CharField(max_length=60, default="UNKNOWN")
    reporter_name = models.CharField(max_length=100, blank=True)
    reporter_contact = models.CharField(max_length=40, blank=True)
    evidence_image = models.ImageField(upload_to="incident_images/", null=True, blank=True)
    evidence_image_name = models.CharField(max_length=160, blank=True)
    evidence_image_data = models.TextField(blank=True)
    camera = models.ForeignKey(CCTVCamera, null=True, blank=True, on_delete=models.SET_NULL)
    device_identifier = models.CharField(max_length=80, blank=True)
    ai_urgency_suggestion = models.CharField(
        max_length=12, choices=URGENCY_CHOICES, default="MEDIUM"
    )
    ai_confidence = models.FloatField(default=0.65)
    ai_analysis_json = models.TextField(blank=True, default="{}")
    coordinator_urgency_override = models.CharField(
        max_length=12, choices=URGENCY_CHOICES, null=True, blank=True
    )
    verification_status = models.CharField(
        max_length=24, choices=VERIFICATION_CHOICES, default="PENDING_VERIFICATION"
    )
    response_status = models.CharField(
        max_length=24, choices=RESPONSE_CHOICES, default="ALERT_RECEIVED"
    )
    assigned_ambulance = models.ForeignKey(
        Ambulance, null=True, blank=True, on_delete=models.SET_NULL, related_name="incidents"
    )
    selected_hospital = models.ForeignKey(
        Hospital, null=True, blank=True, on_delete=models.SET_NULL
    )
    duplicate_of = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.SET_NULL, related_name="duplicates"
    )
    is_simulated = models.BooleanField(default=False)
    is_demo = models.BooleanField(default=True)
    timestamp = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-timestamp"]

    def __str__(self):
        return f"{self.incident_id} [{self.source}]"


class VehicleAlert(models.Model):
    alert_id = models.CharField(max_length=40, unique=True)
    device_identifier = models.CharField(max_length=80)
    latitude = models.FloatField()
    longitude = models.FloatField()
    impact_event_info = models.CharField(max_length=180)
    transmission_status = models.CharField(max_length=40, default="TRANSMITTED_SIMULATED")
    is_simulated = models.BooleanField(default=True)
    incident = models.OneToOneField(Incident, on_delete=models.CASCADE, related_name="vehicle_alert")
    event_timestamp = models.DateTimeField(auto_now_add=True)


class ResponseLog(models.Model):
    incident = models.ForeignKey(Incident, on_delete=models.CASCADE, related_name="response_logs")
    actor = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL)
    milestone = models.CharField(max_length=60)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]


class Notification(models.Model):
    SEVERITY_CHOICES = [
        ("INFO", "Info"),
        ("WARNING", "Warning"),
        ("HIGH", "High"),
    ]
    notification_id = models.CharField(max_length=40, unique=True)
    recipient_role = models.CharField(max_length=20, default="ALL")
    incident = models.ForeignKey(
        Incident, null=True, blank=True, on_delete=models.CASCADE, related_name="notifications"
    )
    title = models.CharField(max_length=140)
    message = models.TextField()
    severity = models.CharField(max_length=16, choices=SEVERITY_CHOICES, default="INFO")
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.notification_id}: {self.title}"

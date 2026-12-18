import django.contrib.auth.models
import django.contrib.auth.validators
import django.db.models.deletion
import django.utils.timezone
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        ("auth", "0012_alter_user_first_name_max_length"),
    ]

    operations = [
        migrations.CreateModel(
            name="User",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("password", models.CharField(max_length=128, verbose_name="password")),
                ("last_login", models.DateTimeField(blank=True, null=True, verbose_name="last login")),
                ("is_superuser", models.BooleanField(default=False, verbose_name="superuser status")),
                (
                    "username",
                    models.CharField(
                        error_messages={"unique": "A user with that username already exists."},
                        max_length=150,
                        unique=True,
                        validators=[django.contrib.auth.validators.UnicodeUsernameValidator()],
                        verbose_name="username",
                    ),
                ),
                ("first_name", models.CharField(blank=True, max_length=150, verbose_name="first name")),
                ("last_name", models.CharField(blank=True, max_length=150, verbose_name="last name")),
                ("email", models.EmailField(blank=True, max_length=254, verbose_name="email address")),
                ("is_staff", models.BooleanField(default=False, verbose_name="staff status")),
                ("is_active", models.BooleanField(default=True, verbose_name="active")),
                ("date_joined", models.DateTimeField(default=django.utils.timezone.now, verbose_name="date joined")),
                (
                    "role",
                    models.CharField(
                        choices=[
                            ("PUBLIC", "Public User"),
                            ("COORDINATOR", "Emergency Coordinator"),
                            ("AMBULANCE", "Ambulance Personnel"),
                            ("ADMIN", "System Admin"),
                        ],
                        default="PUBLIC",
                        max_length=20,
                    ),
                ),
                ("phone", models.CharField(blank=True, max_length=24)),
                (
                    "groups",
                    models.ManyToManyField(
                        blank=True,
                        related_name="user_set",
                        related_query_name="user",
                        to="auth.group",
                        verbose_name="groups",
                    ),
                ),
                (
                    "user_permissions",
                    models.ManyToManyField(
                        blank=True,
                        related_name="user_set",
                        related_query_name="user",
                        to="auth.permission",
                        verbose_name="user permissions",
                    ),
                ),
            ],
            options={
                "verbose_name": "user",
                "verbose_name_plural": "users",
                "abstract": False,
            },
            managers=[("objects", django.contrib.auth.models.UserManager())],
        ),
        migrations.CreateModel(
            name="Ambulance",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("ambulance_id", models.CharField(max_length=40, unique=True)),
                ("operator_name", models.CharField(max_length=120)),
                ("location_name", models.CharField(max_length=140)),
                ("latitude", models.FloatField()),
                ("longitude", models.FloatField()),
                (
                    "availability",
                    models.CharField(
                        choices=[
                            ("Available", "Available"),
                            ("Assigned", "Assigned"),
                            ("En route", "En route"),
                            ("Arrived", "Arrived"),
                        ],
                        default="Available",
                        max_length=20,
                    ),
                ),
                ("response_status", models.CharField(default="Available", max_length=30)),
                ("is_demo", models.BooleanField(default=True)),
                ("last_updated", models.DateTimeField(auto_now=True)),
            ],
        ),
        migrations.CreateModel(
            name="AppSetting",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("key", models.CharField(max_length=60, unique=True)),
                ("value", models.TextField(default="")),
            ],
        ),
        migrations.CreateModel(
            name="CCTVCamera",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("camera_id", models.CharField(max_length=40, unique=True)),
                ("name", models.CharField(max_length=120)),
                ("location", models.CharField(max_length=160)),
                ("latitude", models.FloatField()),
                ("longitude", models.FloatField()),
                ("road_type", models.CharField(default="INTERSECTION", max_length=40)),
                ("is_active", models.BooleanField(default=True)),
                ("registered_at", models.DateTimeField(auto_now_add=True)),
            ],
        ),
        migrations.CreateModel(
            name="Hospital",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("hospital_id", models.CharField(max_length=40, unique=True)),
                ("name", models.CharField(max_length=160)),
                ("location", models.CharField(max_length=180)),
                ("latitude", models.FloatField()),
                ("longitude", models.FloatField()),
                ("contact_number", models.CharField(blank=True, max_length=40)),
                (
                    "available_facilities",
                    models.TextField(
                        help_text="Comma-separated listed emergency facilities (not live bed availability)"
                    ),
                ),
                ("is_demo", models.BooleanField(default=True)),
                ("last_updated", models.DateTimeField(auto_now=True)),
            ],
        ),
        migrations.CreateModel(
            name="AuthToken",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("key", models.CharField(max_length=80, unique=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("expires_at", models.DateTimeField()),
                (
                    "user",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="auth_tokens",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
        ),
        migrations.CreateModel(
            name="Incident",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("incident_id", models.CharField(max_length=40, unique=True)),
                (
                    "source",
                    models.CharField(
                        choices=[
                            ("CCTV_ALERT", "AI CCTV Detection"),
                            ("VEHICLE_ALERT", "Simulated Vehicle/Mobile Crash Alert"),
                            ("PUBLIC_REPORT", "Public Accident Report"),
                        ],
                        max_length=24,
                    ),
                ),
                ("location", models.CharField(max_length=180)),
                ("latitude", models.FloatField()),
                ("longitude", models.FloatField()),
                ("description", models.TextField()),
                ("category", models.CharField(default="Road Collision", max_length=60)),
                ("road_type", models.CharField(default="INTERSECTION", max_length=40)),
                ("vehicles_involved", models.IntegerField(blank=True, null=True)),
                ("impact_indicator", models.CharField(default="UNKNOWN", max_length=60)),
                ("reporter_name", models.CharField(blank=True, max_length=100)),
                ("reporter_contact", models.CharField(blank=True, max_length=40)),
                ("evidence_image", models.ImageField(blank=True, null=True, upload_to="incident_images/")),
                ("evidence_image_name", models.CharField(blank=True, max_length=160)),
                ("evidence_image_data", models.TextField(blank=True)),
                ("device_identifier", models.CharField(blank=True, max_length=80)),
                (
                    "ai_urgency_suggestion",
                    models.CharField(
                        choices=[("HIGH", "HIGH"), ("MEDIUM", "MEDIUM"), ("LOW", "LOW")],
                        default="MEDIUM",
                        max_length=12,
                    ),
                ),
                ("ai_confidence", models.FloatField(default=0.65)),
                ("ai_analysis_json", models.TextField(blank=True, default="{}")),
                (
                    "coordinator_urgency_override",
                    models.CharField(
                        blank=True,
                        choices=[("HIGH", "HIGH"), ("MEDIUM", "MEDIUM"), ("LOW", "LOW")],
                        max_length=12,
                        null=True,
                    ),
                ),
                (
                    "verification_status",
                    models.CharField(
                        choices=[
                            ("PENDING_VERIFICATION", "Pending Verification"),
                            ("NEEDS_REVIEW", "Needs Further Review"),
                            ("VERIFIED", "Verified"),
                            ("REJECTED", "Rejected"),
                        ],
                        default="PENDING_VERIFICATION",
                        max_length=24,
                    ),
                ),
                (
                    "response_status",
                    models.CharField(
                        choices=[
                            ("ALERT_RECEIVED", "Alert received"),
                            ("INCIDENT_REVIEWED", "Incident reviewed"),
                            ("INCIDENT_VERIFIED", "Incident verified"),
                            ("AMBULANCE_ASSIGNED", "Ambulance assigned"),
                            ("AMBULANCE_EN_ROUTE", "Ambulance en route"),
                            ("ARRIVAL_RECORDED", "Arrival recorded"),
                        ],
                        default="ALERT_RECEIVED",
                        max_length=24,
                    ),
                ),
                ("is_simulated", models.BooleanField(default=False)),
                ("is_demo", models.BooleanField(default=True)),
                ("timestamp", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "assigned_ambulance",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="incidents",
                        to="incidents.ambulance",
                    ),
                ),
                (
                    "camera",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        to="incidents.cctvcamera",
                    ),
                ),
                (
                    "duplicate_of",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="duplicates",
                        to="incidents.incident",
                    ),
                ),
                (
                    "selected_hospital",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        to="incidents.hospital",
                    ),
                ),
            ],
            options={"ordering": ["-timestamp"]},
        ),
        migrations.CreateModel(
            name="Notification",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("notification_id", models.CharField(max_length=40, unique=True)),
                ("recipient_role", models.CharField(default="ALL", max_length=20)),
                ("title", models.CharField(max_length=140)),
                ("message", models.TextField()),
                (
                    "severity",
                    models.CharField(
                        choices=[("INFO", "Info"), ("WARNING", "Warning"), ("HIGH", "High")],
                        default="INFO",
                        max_length=16,
                    ),
                ),
                ("is_read", models.BooleanField(default=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "incident",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="notifications",
                        to="incidents.incident",
                    ),
                ),
            ],
            options={"ordering": ["-created_at"]},
        ),
        migrations.CreateModel(
            name="ResponseLog",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("milestone", models.CharField(max_length=60)),
                ("notes", models.TextField(blank=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "actor",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    "incident",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="response_logs",
                        to="incidents.incident",
                    ),
                ),
            ],
            options={"ordering": ["created_at"]},
        ),
        migrations.CreateModel(
            name="VehicleAlert",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("alert_id", models.CharField(max_length=40, unique=True)),
                ("device_identifier", models.CharField(max_length=80)),
                ("latitude", models.FloatField()),
                ("longitude", models.FloatField()),
                ("impact_event_info", models.CharField(max_length=180)),
                ("transmission_status", models.CharField(default="TRANSMITTED_SIMULATED", max_length=40)),
                ("is_simulated", models.BooleanField(default=True)),
                ("event_timestamp", models.DateTimeField(auto_now_add=True)),
                (
                    "incident",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="vehicle_alert",
                        to="incidents.incident",
                    ),
                ),
            ],
        ),
    ]

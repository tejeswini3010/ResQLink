from django.urls import re_path
from . import views

urlpatterns = [
    re_path(r"^dashboard/?$", views.dashboard_overview, name="dashboard_overview"),
    re_path(r"^reset/?$", views.reset_demo_data, name="reset_demo_data"),
    re_path(r"^reports/public/?$", views.submit_public_report, name="submit_public_report"),
    re_path(r"^alerts/vehicle/?$", views.simulate_vehicle_alert, name="simulate_vehicle_alert"),
    re_path(r"^cctv/detect/?$", views.run_cctv_detection, name="run_cctv_detection"),
    re_path(
        r"^incidents/(?P<incident_id>[^/]+)/verify/?$",
        views.verify_incident,
        name="verify_incident",
    ),
    re_path(
        r"^incidents/(?P<incident_id>[^/]+)/response/?$",
        views.assign_ambulance_and_update_status,
        name="assign_ambulance",
    ),
    re_path(
        r"^incidents/(?P<incident_id>[^/]+)/hospitals/?$",
        views.nearby_hospitals,
        name="nearby_hospitals",
    ),
    re_path(
        r"^ambulances/(?P<ambulance_id>[^/]+)/status/?$",
        views.update_ambulance_status,
        name="update_ambulance_status",
    ),
    re_path(r"^ai/predict/?$", views.predict_ai_urgency, name="predict_ai_urgency"),
]

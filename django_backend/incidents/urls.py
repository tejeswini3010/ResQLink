from django.urls import re_path
from . import views

urlpatterns = [
    re_path(r"^auth/me/?$", views.auth_me, name="auth_me"),
    re_path(r"^auth/bootstrap-admin/?$", views.auth_bootstrap_admin, name="auth_bootstrap_admin"),
    re_path(r"^auth/register/?$", views.auth_register, name="auth_register"),
    re_path(r"^auth/login/?$", views.auth_login, name="auth_login"),
    re_path(r"^auth/logout/?$", views.auth_logout, name="auth_logout"),
    re_path(r"^auth/users/?$", views.auth_users, name="auth_users"),
    re_path(r"^auth/users/(?P<username>[^/]+)/?$", views.auth_user_detail, name="auth_user_detail"),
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
        r"^incidents/(?P<incident_id>[^/]+)/link-duplicate/?$",
        views.link_duplicate_incident,
        name="link_duplicate_incident",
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
    re_path(r"^notifications/?$", views.list_notifications, name="list_notifications"),
    re_path(r"^notifications/read-all/?$", views.mark_all_notifications_read, name="mark_all_notifications_read"),
    re_path(
        r"^notifications/(?P<notification_id>[^/]+)/read/?$",
        views.mark_notification_read,
        name="mark_notification_read",
    ),
]

from django.contrib import admin
from .models import (
    Ambulance,
    AppSetting,
    CCTVCamera,
    Hospital,
    Incident,
    ResponseLog,
    User,
    VehicleAlert,
)

admin.site.register(User)
admin.site.register(AppSetting)
admin.site.register(CCTVCamera)
admin.site.register(Hospital)
admin.site.register(Ambulance)
admin.site.register(Incident)
admin.site.register(VehicleAlert)
admin.site.register(ResponseLog)

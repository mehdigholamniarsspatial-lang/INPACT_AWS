"""Top-level URL configuration."""
from django.urls import include, path

urlpatterns = [
    # Ireland Climate Policy Timeline (embedded in the Explorer's "Policy Timeline" tab)
    path("policy/", include("policies.urls")),
    # Publications page and its password; the dashboards themselves are mounted in publication/mount.py
    path("publication/", include("publication.gate")),
    # Personal page of a team member: /research-team/Mehdi-Gholamnia/
    path("", include("people.mehdi_gholamnia.views")),
    path("", include("explorer.urls")),
]

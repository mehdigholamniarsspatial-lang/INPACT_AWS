from django.urls import path
from django.views.generic.base import RedirectView

from . import views
from . import trend_views

urlpatterns = [
    path("", views.index, name="index"),
    # Browsers ask for /favicon.ico on their own; send them to the INPACT emblem
    path("favicon.ico", RedirectView.as_view(url="/static/img/favicon.ico?v=3", permanent=False)),
    # Spatial Environmental Mapping opened on its own ("Open in new window")
    path("map/", views.map_page, name="map_page"),
    path("api/mapeire/", views.mapeire_catalog, name="mapeire_catalog"),
    path("api/mapeire/layer/", views.mapeire_layer, name="mapeire_layer"),
    path("api/edgar/", views.edgar_catalog, name="edgar_catalog"),
    path("api/edgar/layer/", views.edgar_layer, name="edgar_layer"),
    path("api/edgar/totals/", views.edgar_totals, name="edgar_totals"),
    path("api/emep/", views.emep_catalog, name="emep_catalog"),
    path("api/emep/layer/", views.emep_layer, name="emep_layer"),
    path("api/inverse/", views.inverse_catalog, name="inverse_catalog"),
    path("api/inverse/layer/", views.inverse_layer, name="inverse_layer"),
    # Ireland national totals with their 15.9th–84.1st range, per run, and the EPA inventory
    path("api/inverse/national/", views.inverse_national, name="inverse_national"),
    # Download of the selected map layer: GeoTIFF data or a JPEG map with legend
    path("api/map/export/<str:fmt>/", views.map_export, name="map_export"),
    # Time series of a pixel, region or the whole grid (map window's Time series panel)
    path("api/map/timeseries/", views.map_timeseries, name="map_timeseries"),
    # Boundaries of the raster maps (Republic, Northern Ireland, All Ireland) and which dataset covers them
    path("api/map/areas/", views.map_areas, name="map_areas"),
    path("api/map/counties/", views.map_counties, name="map_counties"),
    path("api/overlays/", views.overlay_catalog, name="overlay_catalog"),
    path("api/overlays/<str:layer_id>/", views.overlay_layer, name="overlay_layer"),
    path("api/feedback/", views.submit_feedback, name="submit_feedback"),
    path("api/feedback/gate/", views.feedback_gate, name="feedback_gate"),
    path("api/feedback/schema/", views.feedback_schema, name="feedback_schema"),
    path("api/feedback/access/", views.feedback_access, name="feedback_access"),
    path("api/feedback/summary/", views.feedback_summary, name="feedback_summary"),
    path("api/feedback/download/", views.download_feedback, name="download_feedback"),
    # Trend Analysis (piecewise regression) API — ported from the Streamlit app
    path("api/trend/catalog/", trend_views.trend_catalog, name="trend_catalog"),
    path("api/trend/series/", trend_views.trend_series, name="trend_series"),
    path("api/trend/bundle/", trend_views.trend_bundle, name="trend_bundle"),
    path("api/trend/policies/", trend_views.trend_policies, name="trend_policies"),
    path("api/trend/fit/", trend_views.trend_fit, name="trend_fit"),
]

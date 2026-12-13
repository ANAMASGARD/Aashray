# Mapbox and simulations

Create a browser token restricted to the approved origins and a separate least-privilege server token for [Directions](https://docs.mapbox.com/api/navigation/directions/) and [Geocoding](https://docs.mapbox.com/api/search/geocoding/). Set the three Mapbox keys in the environment example. Use `mapbox://styles/mapbox/standard` for 3D buildings. Rebuild for browser key changes.

The address lookup is disabled until `MAPBOX_PERMANENT_GEOCODING=true`. Mapbox requires permanent storage rights to save geocoding results. Check eligibility and costs before enabling it. Address text, typed coordinates and explicit GPS selection work without geocoding. Review the pin and accuracy before submission.

Reviewers can filter the map by category, urgency, verification and age. Heatmaps use one point per incident, with clusters, labeled markers and a separate location-pending list. A viewport is saved in session storage. The India-wide opening camera is a viewing position only. Facilities must be entered and source-checked in Resources. The directory filters by category and searches within 50 km of a selected point. No nearby facility data is fabricated.

Open a located incident as an admin. Select a simulated origin on the map and choose **Calculate route**. Play, pause or reset the journey. Turf interpolates position and heading over a Directions polyline. The original project model is [generated here](../scripts/vehicle.mjs) and rendered through a [Mapbox model layer](https://docs.mapbox.com/mapbox-gl-js/style-spec/layers/#model). Rebuild it with `node scripts/vehicle.mjs`. The simulated origin is recorded. Playback is local. The typed responder interface has no connected GPS source. Check visibility and orientation on a WebGL-capable browser with a real token.

Routes are illustrative. Actual closures, accessibility and responder availability are unknown. The public demo uses a separate fictional city graphic and no Mapbox calls.

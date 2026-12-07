# Course data: verified geometry only

## Charwood findings, December 6, 2026

The official course website identifies Charwood Golf Club at 222 Clubhouse Drive, West Columbia, South Carolina, and links an official scorecard image. That confirms a course identity and a possible review source; it does not supply usable hole/hazard coordinates or permission to republish every image.

OpenGolfAPI search returned one matching course, ID `5a9fcb9b-5bb8-4424-861b-684f5128d444`. The public detail endpoint returned 18 hole records, but **zero** had tee coordinates, green center/boundary, fairway polygon or hazards. It also contained discrepancies: its stated Green tee total was 5729 while Green hole values summed to 5697; stated Black total was 6365 while Black hole values summed to 3833. These are provider inconsistencies, not verified course measurements. None are seeded into live yardage recommendations.

The provider search response declared ODbL-1.0 and attribution to OpenStreetMap contributors via OpenGolfAPI. OSM data requires appropriate attribution and license treatment; open data does not mean unlimited free tile/server usage. This build uses no external tile service. Never trace copyrighted commercial imagery without appropriate permission.

Sources checked:

- Official course: https://charwood.com/course-details/
- Provider docs: https://www.opengolfapi.org/docs/
- Public search: https://api.opengolfapi.org/v1/courses/search?q=charwood
- Public detail: https://api.opengolfapi.org/api/v1/courses/5a9fcb9b-5bb8-4424-861b-684f5128d444
- OSM license/attribution: https://www.openstreetmap.org/copyright

## Reviewed import format

Course Library accepts a JSON object with an ID, name, tee set, provenance, explicit review flag/date and hole geometry. Store a separate ID per tee/routing combination to avoid confusing tee origins. Course correction replaces that ID only after confirmation; export a backup first. There is no fabricated example geometry in the production site.

```json
{
  "id": "charwood-green-REVIEWED",
  "name": "Charwood Golf Club",
  "tees": "Green",
  "source": "REPLACE with the actual licensed source and attribution",
  "verified": true,
  "verifiedAt": "2026-12-06",
  "holes": []
}
```

An empty holes list is only a metadata shell and produces **no yardages**. Set verified true only after a real geometry review, not merely because the provider returned a record. The sample above is documentation, not a completed review.

Each hole supports `number`, optional verified `par`, `tee` and `center` points, `green` and `fairway` polygons, `line` playing polyline, and `features:[{name,kind,polygon}]` with kind `bunker`/`water` or a descriptive mapped category. All points are `[longitude, latitude]`, WGS84 decimal degrees; polygons need at least three points and may repeat the first to close. The current importer supports single simple polygons, not multipolygon holes. Do not flatten disjoint hazards into invented connecting edges. Curated provider adapters and editing/version history remain future work.

Green front/back and hazard near/far are intersections with a chosen horizontal line. The center is a mapped target, never an assumed pin location. The implementation uses geodesic point distances and a local planar approximation for polygon intersections (appropriate for course-scale geometry, not global navigation). Large/dateline-crossing geometry is outside the supported scope and should not be imported.

Location older than 60 seconds or worse than 30 meters is hidden from yardage calculations. A manually selected position is explicitly labeled. UI refreshes stale positioning at five-second intervals; watch snapshots validate at request time. GPS is never used to infer tree heights, trajectory, wind or elevation clearance. Competition mode blocks target-line planning and carry recommendations, but actual rules/local restrictions still need checking.

## Course lookup and field marking — December 6, 2026

Course Library now reads keyless name search at `/api/v1/courses/search?q=...&limit=12` and details at `/api/v1/courses/{id}`. HTTP/CORS checks passed, but Charwood holes_data still has zero centers. The adapter accepts only explicit green.center points; it never uses course latitude/longitude, tee yards or inferred pin positions. A user checks available hole locations before saving, and duplicate lookup preserves existing mapping. The lookup does not fetch maps, use commercial tiles, send private golf records or send precise GPS. Public API availability/rate limits are outside our control; failures preserve saved courses.

The optional field marker requires explicit confirmation that the user is physically at the correct green center, a real GPS fix <=10 seconds old with <=10 m reported accuracy, and confirmation before replacing a center. It preserves boundaries and other saved holes, records measurement provenance, and supplies no flag/front/back/hazard coordinates. It needs on-course acceptance testing. Mixed provider data retains OSM/OpenGolfAPI attribution; redistributing a derived course database must preserve ODbL attribution and applicable share-alike terms. Personal golf records are not sent to that provider.

Sources checked: https://www.opengolfapi.org/docs/ ; https://courses.opengolfapi.org/pricing ; https://courses.opengolfapi.org/legal/terms ; https://api.opengolfapi.org/openapi.json . A small one-off Overpass check returned HTTP 406; no Overpass production dependency was added.

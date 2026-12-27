# SkySuite & xAnomaSuite

One maintained application, two Twitch editions. [Download the latest release](https://github.com/Ravinity/SkyQueue/releases/latest).

| Edition | Twitch channel | Default music command | Theme |
|---|---|---|---|
| SkySuite | SkyraStyles | `!ssr` | Rose & lavender |
| xAnomaSuite | xAnomaLee | `!sr` | Celestial violet & gold |

Use the Setup ZIP for a new PC and the Update ZIP for an existing installation.
Both offer the same music, clip, OBS effects and voice modules with independently
configured channel settings, permissions and account sign-in. No music,
credentials, or private data is included. The Windows install folders are
separate; do not run both on the same machine at the same time (shared ports).

## Synchronized releases

- Edit common source in `core/` and the moderator panel template in `mod/template/`.
- Set the next version once in `brands.json` when ready to release.
- Push to main. GitHub Actions builds, tests, and validates both editions.
- The publishing job validates all four packages and a checksum manifest, then
  uses the GitHub CLI to create a draft, upload the entire asset set and publish
  as latest after uploads succeed. It verifies the live asset checksums afterward.
- Commits without a version bump are tested but do not replace existing releases.
  A failed build or missing asset prevents publishing both editions.
- Each client checks this same release repository and validates the matching
  edition's update ZIP. Automatic checks are distinct from installing an update;
  the owner's confirmed update controls remain in place.

## Local development

Python 3.12, Node.js 24.24.0, and the pinned Pillow build dependency are required.

```sh
python -m pip install -r requirements-build.txt
python build.py
python scripts/release_pair.py
```

Inspect `dist/` for both editions, package checksums, and test logs. No account
sign-in is required for the tests. Windows/live Twitch and Spotify acceptance
still requires an owner smoke test between streams.

The separate installation directories and the public repo name preserve the
existing SkyQueue update channel. Do not rename the release ZIPs. For every
future stable release, include both branded Update ZIPs.

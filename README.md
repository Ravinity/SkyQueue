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

## Settings search and outgoing raids in 2.2.0

Search from Accounts, Modules or the request desk. Try `triggerfire`, `raid timer`
or `cooldowns`. Results on other pages open in a new tab to preserve edits.

To stop OBS streaming automatically when a raid sends viewers, sign in to
Twitch, open Modules and search for **raid**. Enable **End stream after outgoing
raid**. Save the OBS WebSocket port, enter the password and choose **Test OBS
and arm**. Confirm the local OBS instance is for this channel. Wait for **Armed**.
This works without enabling TriggerFyre. Use **Disarm** to cancel the automation.

Twitch reports both countdown completion and Raid Now through the same
[outgoing raid event](https://dev.twitch.tv/docs/eventsub/reference/channel/#channel-raid).
Incoming or canceled raids do nothing. A missed or suppressed event leaves OBS
running. Check the OBS status and stop manually if needed. The suite sends only
the stream stop command. Check OBS settings for linked recording behavior.
Arm again after a raid, restart, Twitch sign-in change or port change.

## TriggerFyre setup

[Connect TriggerFyre to OBS and test Pause and Restore](docs/TriggerFyre.md).
In either edition, open **Accounts → Modules → TriggerFyre** for the steps.
Pausing the overlay leaves Twitch channel point redemptions active.
The same guide is included as `TriggerFyre.txt` in both ZIPs and in Extras.

## Update messages in 2.1.1

| Channel | Check running version | Install and restart |
|---|---|---|
| SkyraStyles | `!skyupdate` | `!skyupdate force` |
| xAnomaLee | `!xanoupdate` | `!xanoupdate force` |

The owner or the authorized Ravinity_ account can check the current version and
available release. With chat replies enabled, a forced update announces the
running and target versions before download. The new process confirms its own
version once it joins the same channel. This confirms Twitch connectivity only.
If sign-in is required, reconnect in Accounts. Check the version again if you
miss a message. Older releases still need `!skyupdate force` for the upgrade
to 2.1.1, and cannot announce the start of this first upgrade.

## Clips and highlights in 2.1.0

Music and Clips start enabled. The first upgrade to this version turns Clips on
once on existing installations, retaining the audience, filters and delay. You
can switch it off again in Modules. Reconnect Twitch to approve clip and broadcast
access. Enable clips and store past broadcasts on Twitch. Keep chat replies on
to see confirmations. Disable conflicting clip bots.

- `!clip 45s Perfect landing` acknowledges the request when Twitch accepts it.
  The second reply includes a public link only after Twitch confirms the clip.
  Omit the duration for 30 seconds. A title is required.
- Moderators and the broadcaster can use `!highlight start [title]` and
  `!highlight stop` or `!starthighlight` and `!stophighlight`. The moderator
  panel also includes both buttons. Use the updated moderator ZIP from Extras.
  With Clips enabled, these commands put two markers on the same live broadcast.
  Review the times under Modules and publish the segment in Twitch Highlighter.
- Starting with an installed 2.1.0, a forced update tries to reconnect Twitch
  and the previously active Spotify device. The updater carries a Windows
  user-encrypted session in memory for up to two minutes. It verifies the
  broadcaster, permissions and device before resuming. The first upgrade from
  older versions, ordinary quits and local manual updates require sign-in.
  Reconnect in Accounts if grants changed or the original device is unavailable.
  Requester tracking and pending undo timers reset on restart.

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

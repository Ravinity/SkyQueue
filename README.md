# SkyraStudio & XAnomaLee Studio

One maintained application, two Twitch editions. [Download the latest release](https://github.com/Ravinity/SkyQueue/releases/latest).

| Edition | Twitch channel | Default music command | Theme |
|---|---|---|---|
| SkyraStudio | SkyraStyles | `!ssr` | Rose & lavender |
| XAnomaLee Studio | xAnomaLee | `!sr` | Celestial violet & gold |

Use the Setup ZIP for a new PC and the Update ZIP for an existing installation.
Both offer the same music, clip, OBS effects and voice modules with independently
configured channel settings, permissions and account sign-in. No music,
credentials, or private data is included. The Windows install folders are
separate; do not run both on the same machine at the same time (shared ports).

## What changed in 3.5

**SkyraStudio on Windows** now checks Twitch moments against five of Skyra’s public gaming Reels. Open **Twitch edits → Draft queue → Review** to watch each draft. Choose **Keep**, **Revise** or **Reject**. [How to use and undo your decisions](docs/Twitch-Edits.md#review-your-drafts). Decisions stay on this PC. Neither an Instagram login nor a paid analytics service is required.

## What changed in 3.4.1

**SkyraStudio on Windows** can use your own [Instagram Reels](docs/Twitch-Edits.md#my-instagram-reels) alongside your YouTube hits. It uses four outside gaming examples to break close ties between matches to Skyra’s own Shorts. No analytics subscription or new sign-in is required. [Compare timing or add another example](docs/Twitch-Edits.md#compare-outside-timing).

## What changed in 3.4

**SkyraStudio on Windows** gives extra weight to strong Twitch moments that resemble Skyra’s high-performing Shorts. Open **Twitch edits** and choose **Make Shorts** as usual. Look for **Why this Short** in Review. [How to change priority or add a private analytics export](docs/Twitch-Edits.md#prioritize-my-top-shorts).

## What changed in 3.3

**SkyraStudio on Windows** now accepts Twitch share links in **Twitch edits**. Paste one finished public VOD or up to ten clip links and choose **Make Shorts**. Check the queue and open **Review** for the private MP4s. [First-time setup and the full scan option](docs/Twitch-Edits.md).

The quick pass looks for up to ten distinct moments per VOD. A clip can yield one Short. Weak or repeated moments may produce fewer drafts. The editor stays exclusive to SkyraStudio.

## What changed in 3.2

The new desktop shortcuts are SkyraStudio and XAnomaLee Studio. The archive names, Windows data folders and moderator update commands stay the same so older installations can update. Select the ZIP starting with your Twitch channel name.

SkyraStudio has an optional [Twitch editing guide](docs/Twitch-Edits.md). Open **Twitch edits** from Accounts. Searches, local drafts and automatic import settings stay off chat and overlays. Sign in again after enabling clip downloads.

XAnomaLee Studio keeps the shared chat, music, clip, marker, phone and OBS tools. Its installer includes no editing worker or extra Twitch permission.

## What changed in 3.1

- **Private iPhone mod desk**. Use one dashboard for both channels. In
  Accounts → Guides & mod tools, extract Phone-Moderator.zip on an always-on
  computer you control. [Pair your iPhone with Tailscale](phone/READ%20ME.txt).
  Only the paired device can open the page. Your Twitch login determines
  which channels you can control. Each tap sends a public command as you.
  The broadcaster’s copy must be connected. Keep the host running and restart
  the phone companion separately when you upgrade it.
- **Search**. Request `Luma - Northern Lights` or `Northern Lights — Luma`
  after the channel’s request command. The suite checks dashed requests for
  a close match before adding anything. Try `auto-arm` or `mod-dashboard` in
  settings. Search also works in the offline desk preview.

## What changed in 3.0

Open **Help** in the upper right of Accounts, Modules or the desk. Search for a
task like `request`, `clip` or `raid`. The steps use this channel's command
prefix. The links open in a new tab so you can follow along.

- **Request desk** shows the Twitch live status, session length, connections,
  raid readiness and queue. Collapse the navigation with the menu button.
- **Theme editor** previews dark, light and OLED modes. Change the accent,
  glow and corners, then drag rows or use arrows to rearrange the desk.
  Save keeps your choices across restarts. Cancel discards the preview.
  Reset restores the edition defaults once saved. Low resource mode turns
  off animations, blur and glow. Reduce motion also honors the device setting.
- **OBS & music** previews the current local pick, queue, request status and
  brief request alerts. These sources stay blank when there is nothing to show.
  To change their accent, use Limits & filters. Show requester in OBS controls
  the name in alerts. Keep private Spotify audio and artwork off the broadcast.
- **Private OBS dock** goes in Docks → Custom Browser Docks on the same PC.
  Copy its URL under OBS & music. The dock has control access. Never add it
  as a viewer source or expose the local server to the network.
- **Moderator controls** have a narrow layout with large buttons. Get the new
  moderator ZIP from Accounts → Guides & mod tools. Run it locally on Windows.
- **Try it offline** by opening the edition's Preview HTML from Support.
  It uses sample data. Reopen the demo to discard changes.

### Before going live

1. Open Accounts, sign into Twitch and connect a private Spotify device if needed.
2. Choose Simulator and try a request. Check the role limits and filters.
3. Check the overlay preview, OBS audio routing and your request status.
4. If you use automatic raid shutdown, look for Raid armed once live.

## Automatic song requests and outgoing raids in 2.3.0

Search from Accounts, Modules or the request desk. Try `triggerfire`, `raid timer`
or `cooldowns`. Results on other pages open in a new tab to preserve edits.

**Song requests** skip local review by default, including after upgrading. Matching
files go to Up next. Unmatched picks are display-only and may appear in chat and
on the overlay. Enable Local files only to reject unmatched viewer requests.
Existing holds stay in review. Filters, limits and Spotify auto-queue still apply.
Search for **Review local requests** to bring back manual approval.

**One-time OBS setup** works with TriggerFyre on or off.

1. Open OBS on the streaming PC, enable the WebSocket server and keep authentication on.
2. Sign into the suite with this channel's Twitch account. In Modules, search for **raid** and enable **End stream after outgoing raid**.
3. Save the WebSocket port (usually 4455). Enter the OBS password and choose **Save OBS & auto-arm**. Confirm this OBS instance streams to this channel. You can do this while offline.
4. Keep the suite running and Twitch connected. When OBS starts streaming and Twitch confirms the channel is live, check for **Armed**. Each subsequent broadcast arms automatically.

Windows encrypts the password for the current Windows user. The suite reuses it
for this Twitch account and local port across restarts and updates. Save it again
after changing the password or port. Switch auto end off to disarm or select
**Forget password** to disarm and delete the saved credential.

Twitch reports both countdown completion and Raid Now through the same
[outgoing raid event](https://dev.twitch.tv/docs/eventsub/reference/channel/#channel-raid).
Incoming or canceled raids do nothing. A missed or suppressed event leaves OBS
running. Check the OBS status and stop manually if needed. The suite sends only
the stream stop command. Check OBS settings for linked recording behavior.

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

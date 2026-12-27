# SkyraStudio • Twitch edits

## Update once on Windows

1. Quit the old app in Accounts. Extract the SkyraStyles Update ZIP and run Update SkyQueue.cmd. For a new PC use the SkyraStyles Setup ZIP and Install SkyQueue.cmd instead. Keep Support alongside the launcher.
2. Open SkyraStudio from the desktop. The old install folder and settings stay in place. You do not need the old standalone pilot, a separate Node installation or an OBS script. Close the pilot watcher if you used it.
3. Install Ollama from https://ollama.com/download/windows and open it. In PowerShell, run the following lines one at a time. Skip items already installed.

    winget install --id Gyan.FFmpeg -e
    winget install --id yt-dlp.yt-dlp -e
    ollama pull qwen3-vl:4b

4. Restart Windows, open Ollama and SkyraStudio, then open Twitch edits. Choose Check tools. Only public VOD imports need yt-dlp.
5. For clips, check Allow clip downloads and Save settings before signing in. In Accounts sign in with Twitch as SkyraStyles. If you were already connected, disconnect accounts outside a stream and sign in again. Reconnect Spotify if needed. Your Twitch public Client ID stays in the app. Never enter a secret. Review the permissions on Twitch.

## Prioritize my top Shorts

1. Open **Twitch edits**. Priority starts on. Paste a Twitch link and choose **Make Shorts**.
2. In **Draft queue**, open **Review**. **Why this Short** links a matched moment to one of Skyra’s public hits. Watch the setup and payoff together. Unmatched moments can still qualify.
3. To compare the original ranking, clear **Prioritize my top Shorts** under **Automatic editing**, choose **Save settings**, then **Edit again**. Existing files stay on the PC.

**Optional private analytics**

1. In YouTube Studio, open Analytics and Advanced mode. Filter for Shorts and use the Content breakdown. Pick a date range covering the reference videos. Export the table as a CSV and unzip it first.
2. Keep **Content** (video ID) and **Engaged views** or **Views**. For a better comparison, include **Average percentage viewed (%)**, **Stayed to watch (%)** and **Shares** if available. Use English column names and one row per video.
3. Open **Twitch edits → Automatic editing → Shorts performance**. Choose the table CSV, then **Use this CSV**. Check the matched count. An import replaces the previous numbers. Use **Remove imported data** to restore the public comparison.
4. Choose **Edit again** to apply changes to an old job. You can delete the original CSV separately. Studio keeps matching IDs and numbers in its local editor settings. Imports never go into the prompt, the Council, chat or an overlay.

**How priority works**

The December 27, 2026 snapshot contains public YouTube views, upload dates and durations from SkyraStyles. The editor skips posts under seven days old at capture and a likely duplicate. It compares each reviewed example with the median of 20 nearby uploads. A reference needs at least three times that median. This comparison cannot separate editing from topic, exposure time or changes in view counting.

The scan and the closer review must agree on an observable pattern such as a false victory, a reveal or a comparison. The closest example gets more influence for stronger relative performance and similar timing. The bonus is capped at 1.2 points after the minimum score check. It never forces a duration. A closer review may check up to two more candidates. The longer story uses the original scores.

A private export needs five eligible matches with positive counts including a reference hit. Engaged views take precedence where supplied. For matched examples the editor blends in the relative ranks of views, available watch percentages and shares per view within that table. Sparse reports count less. The blend is capped at half the example weight calculation. This is local example-based ranking. The underlying video model stays unchanged. No result guarantees future reach.

## Make Shorts from a Twitch link

1. Copy a Twitch link to a finished, public SkyraStyles broadcast. Or copy one to ten of her clip links.
2. Open **Twitch edits**. Paste the link or put each clip link on its own line. Choose **Make Shorts** once. Sign in and set up the tools above on first use.
3. Keep the PC and Ollama running. Check **Draft queue**. If the queue is paused, choose **Resume queue**.
4. Choose **Review** to watch the drafts. Check the framing, text and audio before sharing. Nothing is posted for you.

The quick pass makes up to ten vertical Shorts from a VOD or one from each clip. It keeps your minimum score, camera and caption settings. It can return fewer drafts, including none. Repeated links reuse the existing queue entry. For an existing job choose **Review** or **Retry**.

A Twitch timestamp such as ?t=1h22m15s and matching viewer clips help guide the scan. The editor samples up to 32 windows of a long VOD, including quieter sections. Audio changes can point to places to look. A loud reaction alone does not qualify. The full VOD still downloads, so processing can take time. To search more thoroughly or make a longer story use the full scan below. Both scans reuse the same local recording.

Only supported HTTPS Twitch links work. Avoid shortened links. If one clip is unavailable or belongs to another channel, remove it and submit the group again. The app checks every link before adding the group. It does not save the pasted URL.

## Full scan and long videos

1. Select Twitch edits, then Find VODs & clips. Use Look back and Ending on for older streams. Search uses UTC dates. Pick a narrower window if a search is truncated.
2. Choose one clip and Edit selected. A clip can produce one Short. A completed public past broadcast can produce several Shorts and one longer draft. Source clips on the selected VOD add focus ranges when Twitch supplies their offsets. The rest of the VOD is still scanned.
3. Keep the app and Ollama open. Review opens a private page with MP4s. Check the camera and sound before sharing. A weak recording may produce no draft. Review decisions are for you. They do not publish or train a model.
4. For new streams, turn on New clips or Finished public VODs and save. Checks run every five minutes while the app is open and connected. Already seen items stay in history. The first automatic scan starts from when the switches were enabled. For an extended absence, use a manual search. Pause stops new work after the active job finishes. Stop interrupts the current job.

## Files and corrections

Sources opens the download folder. Keep enough space for the recording, a temporary working copy and the render. The app checks an estimate before starting and requires at least 5 GB free for editing. It keeps the original Twitch downloads. A long VOD can take hours. Remove your own cached copies only once you have verified your drafts and backups.

If a public VOD download fails, try updating yt-dlp. For your own creator download from Twitch Video Producer, place the MP4 in Sources under the exact filename in the queue and select Retry. Use only material you have the right to edit. The importer does not use browser cookies, access private media or restore muted audio. Some expired or restricted items cannot be retrieved. Keep Store past broadcasts and publishing enabled on Twitch for future VODs.

For custom timing open Highlights, mark Focus or Skip intervals on the source MP4 and save the highlights file beside the video. Choose Edit again. Changing a setting or the highlights creates a separate draft. Identical completed runs reuse the existing result.

Twitch does not supply OBS camera positions with these files. Automatic vision checks roughly one frame per second of selected Shorts. Unclear intervals keep the whole picture. Check rapid moves in Source timing. Long videos preserve the original composition.

For dialogue, put a timed .srt file beside the MP4 with the same base name. Or install Python and faster-whisper with a local CTranslate2 model in the Speech folder beside Sources, then enable local speech recognition. The default visual scan cannot hear words. Rendering keeps the first audio track. Check the audio and any music rights separately.

## Privacy

The editor uses the connected channel session. Twitch requires channel:manage:clips for owner downloads. That permission is optional. The editor calls only GET endpoints for clips, archives and live status. It sends no chat messages. Turning off clip access stops new clip downloads. Reconnect to drop the permission from a subsequent session. Imports, local editing and queue status stay off viewer overlays and the moderator tools. Keep your operator window off the captured screen.

The app stores files in %LOCALAPPDATA%\SkyraStyles\SkyQueue\Data\SkyraStudio. Double-check the destination if you share a Windows account. Council integration remains an offline, manual metadata export only.

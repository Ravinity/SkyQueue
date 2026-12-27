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

## Try one clip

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

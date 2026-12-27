# TriggerFyre setup for SkyraStudio and XAnomaLee Studio

Use this guide on the Windows PC running OBS Studio. Allow a few minutes before
going live. If your TriggerFyre overlay already works, keep it and start at step 2.

**Pause effects hides the overlay in OBS. Viewers can still spend channel points.**
If you want to stop spending, pause the affected rewards in Twitch as well.
Effects from other browser sources and external actions can still run.

## 1. Get your overlay

1. Open the [TriggerFyre dashboard](https://overlays.thefyrewire.com/widgets/triggerfyre/) and sign in with the Twitch account for this channel.
2. Set up a trigger, such as an image linked to a chat command or reward.
3. Copy your account's overlay URL. Keep it private. Paste it only into the OBS Browser source, never into chat, the suite's OBS source field or a support screenshot.

## 2. Prepare the OBS source

1. In OBS, select a scene. In Sources, choose **+ → Browser** and name it **TriggerFyre**. If you already have a dedicated Browser source, open its Properties and keep its existing name.
2. For a new source, leave Local file off, paste the overlay URL in URL and match the width and height to your canvas. Place the overlay above the game capture so viewers can see it.
3. Check **Shutdown source when not visible** and select OK. This unloads the overlay when it is hidden, including when it is absent from the active scene.
4. In other scenes that need effects, choose **+ → Browser → Add Existing** and select the same source. Separately named copies will keep working independently. Avoid combining unrelated alerts with this source.

## 3. Connect OBS to the suite

1. In OBS, open **Tools → WebSocket Server Settings**. Enable the server and leave authentication on. Note the port (usually 4455) and get the password from Show Connect Info. Keep it off stream.
2. Use OBS WebSocket 5.4 or newer. The suite connects to OBS on this PC only. No router port forwarding is needed.
3. Open **Accounts → Modules → TriggerFyre** in your suite. Turn the switch on. Enter the exact OBS source name, including spaces, and the same WebSocket port. Select **Save settings** at the bottom.
4. Enter the OBS WebSocket password, then click **Test**. A successful result shows the number of source placements across scenes and groups. Test checks the connection and source settings without playing an effect or changing visibility.

Test clears the password field and holds the password for this session. To reuse it across streams, sign in to Twitch, enable **End stream after outgoing raid**, enter the password and select **Save OBS & auto-arm**. Windows encrypts it for your Windows user. TriggerFyre can reuse it with the same Twitch account and OBS port. The suite must stay open and connected. Turn off auto end to disarm, or select **Forget password** to remove the saved password.

## 4. Check Pause and Restore before going live

1. Start with the source visible in your active scene. Use a test trigger you control to check that the overlay works.
2. Select **Pause effects**. Check the eye icon beside TriggerFyre in OBS. The suite hides each enabled placement of that source in the current scene collection. Try the test trigger again without spending points.
3. Select **Restore**. Check the overlay again after it reloads. Only the placements that were enabled before the pause should turn back on.
4. Restore before renaming or deleting the source, changing collections or switching off the module. If you paused rewards in Twitch, resume them separately when ready.

## Troubleshooting

- **Connection failed** — Start OBS on the same PC. Compare the server port and password with OBS, save any edits, re-enter the password and select Test.
- **Source missing** — Copy the name from the Sources list, including spaces. Select the Browser source itself, not its group, scene, overlay URL or an OBS Browser dock.
- **Test works but Pause fails** — Check the shutdown option and update OBS if it lacks WebSocket 5.4. Test can succeed on an older server even if it cannot verify an item before hiding it.
- **Already hidden** — All placements were off. Make the intended source visible in OBS before testing Pause again.
- **Effects still play** — Look for other copies of the overlay, audio from a different source or a separate automation. This control affects one named source.
- **Restore pending** — Return to the original scene collection with the original source and scenes. Re-enter the password if needed and select Restore. If you deleted and recreated a scene item, its ID may have changed. Check visibility manually and recover the original scene collection if necessary.

## Official references

- [OBS Browser Source](https://obsproject.com/kb/browser-source)
- [OBS remote control guide](https://obsproject.com/kb/remote-control-guide)
- [OBS WebSocket request reference](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md#getsceneitemsource)

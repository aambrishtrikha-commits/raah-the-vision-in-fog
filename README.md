# Raah

Built by AppD AI, a DPIIT-recognised startup

Raah is an open-source web app for enhancing foggy and low-light footage from a live camera, photos, or recorded videos. WebGL processing runs in the browser, with a 1280-pixel limit on the long edge. Raah keeps media on your device and supports before-and-after comparison, PNG and video export, and offline use.

[Project website: raah.appd.ai](https://raah.appd.ai)

## Near Zero v2

The heavy fog demo and shared tabs start in Near Zero v2. Choose **Near Zero v2** in the preset strip or enhancement menu to review footage with diffuse headlight glare or faint vehicle markings. Drag the divider to compare the original and processed views of the same frame. The filter adjusts contrast at three scales and limits bright highlights. It can also emphasise reflections, droplets or compression noise. It cannot recover details the camera did not capture. Use only for stationary or passenger review, never for driving guidance.

## Vision Studio

Open the [studio](https://raah.appd.ai/) directly. Use the media Library, workflow selector, Original, Split, Pair and Enhanced views. Tap Help for the [Classic tools](https://raah.appd.ai/classic.html) with the original sample and longer clip recording.


Open Library, select Night traffic and play. Use Pair or Split, adjust Light â†’ Glare control and try the other presets. Review visibility of vehicles in shadows. The brightness mapping cannot recreate details lost to saturation. Auto uses luminance percentiles. Edge highlight emphasises contrast boundaries across the scene. Use only for stationary or passenger review. No navigation or driving guidance.

Open accepts photos or single-track standard MP4/MOV with browser-supported codecs and timing tables. Pick multiple files to queue them. The camera requires HTTPS or localhost and explicit permission. Frame stepping visits presentation times and is subject to browser seeking. The performance counter measures rendered updates. Fullscreen uses expanded layout on browsers without fullscreen support.

Choose a workflow from Fleet review. Tune has 15 controls. Save presets locally. Bookmarks are tied to a video and browser profile. Reports hold up to eight manually selected frames in the current session. Use Export â†’ Add to report, then Sheet PNG and Settings JSON. Sampled bright and dark pixel counts and channel spread describe the image, not visibility or safety performance. Evaluate motion artefacts manually.

Exports use up to 1280 pixels on the long side for processing. Comparison recordings are silent at browser speed for up to 60 seconds. MP4 or WebM depends on MediaRecorder support. Keep this tab in front. Check for dropped frames on your phone.

## Media
- [Fog highway Â· Orhan Pergel](https://www.pexels.com/video/a-highway-with-cars-driving-on-it-in-the-fog-19107642/), short silent excerpt.
- [Night traffic Â· Meenakshi Vinay Rai](https://www.pexels.com/video/night-traffic-5258413/), eight-second silent excerpt.
- [Pexels licence](https://www.pexels.com/license/) applies to those clips.
- [Hillside bend Â· Deshna Subramanian](https://commons.wikimedia.org/wiki/File:Foggy_road_with_Greenery.jpg), CC0.
- See LICENSE for code attribution and OFL.txt for Manrope. AppD AI branding belongs to AppD AI.


## Run locally

Serve the extracted folder on localhost for the media library, camera and offline installation testing.

1. Open a terminal in the extracted `Raah` folder.
2. Run `python -m http.server 8080`.
3. Open [http://localhost:8080](http://localhost:8080) in a WebGL-capable browser.

## Host on raah.appd.ai

Publish the contents of the extracted `Raah` directory to the document root for `https://raah.appd.ai/`. There is no build step. PHP serves campaign redirects and aggregate counts. Serve `sw.js` from the same directory as `index.html`. Camera permission and offline caching depend on the browser and a secure origin. When the header says **Available offline**, the cached app can reopen without a connection. Install from the browser menu if supported.

The animated logo is in [Raah.svg](Raah.svg). The square mark is in [icon.svg](icon.svg).

## Classic tools

- Open a photo or video, load the built-in illustration, or start the live camera. The first camera choice prefers the rear camera when available.
- Use **Auto** to pick an enhancement preset from scene brightness and color statistics. **Fine-tune** exposes manual controls. Auto is a heuristic and may select the wrong preset for bright or low-contrast scenes.
- Drag the compare handle or use the slider to inspect a split view of the same frame.
- **Save PNG** exports the full enhanced frame. **Record clip** records up to five minutes of the enhanced camera or video playback, without audio. Select **Download clip** when the clip is ready. Clip format and source decoding depend on browser support.

Use the live camera while parked or as a passenger. Enhancement can obscure or exaggerate details.

## Launch tracking

- [Tracked link for Vaibhav Sisintyâ€™s Short](https://raah.appd.ai/vaibhav)
- [Tracked link for the LinkedIn launch post](https://raah.appd.ai/linkedin)

- [Tracked link for Facebook](https://raah.appd.ai/facebook)
- [Tracked link for Instagram](https://raah.appd.ai/instagram)
- [Tracked link for WhatsApp](https://raah.appd.ai/whatsapp)

Each short URL redirects to Raahâ€™s homepage with its own campaign parameters.

Raah records daily UTC totals for tagged page loads and outbound GitHub clicks. The Short uses `short_visit` and `short_github_click`. LinkedIn uses `linkedin_visit` and `linkedin_github_click`. Facebook, Instagram, and WhatsApp each use their channel name followed by `_visit` or `_github_click`. Clicks outside those campaigns use `other_github_click`. Attribution uses the campaign on the current page. The app sends only the event name and uses no analytics cookies, visitor IDs, or media data. Page loads are counted as visits, so reloads can increase the total.

The production endpoint runs on PHP. On Hostinger, the account owner can read `.raah-analytics/daily.json` in the `appd.ai` domain directory above `public_html`. The counters are private and stay in place across app deployments.

## Source and attribution

AppD AIâ€™s current WebGL renderer uses sampled luminance percentiles to enhance contrast, protect foreground shadows, and preserve color. Earlier Raah releases adapted Narendra Sisodiyaâ€™s MIT-licensed [Fog Vision](https://github.com/nsisodiya/fog-vision) renderer from upstream `index.html` Git blob `148be2f204fd05f8b60ca92910668b540664d52b`. The [MIT license](LICENSE) retains the upstream and AppD AI copyright notices. [RastaDrishti](https://github.com/Intruder0512/fogvision) informed the video and offline workflow. The Classic tools sample is an original illustration generated by the app.

The repository link uses the [GitHub mark from Octicons](https://github.com/primer/octicons/blob/main/icons/mark-github-16.svg) under its [MIT license](github-mark.LICENSE).

## Automotive and EV camera evaluations

Raah is an open-source WebGL app for reviewing foggy and low-light footage. It processes media on the device and lets teams compare the original and enhanced views at the same playback position. The night demo uses a live phone-camera recording. It illustrates how raising shadow detail can also make grain and glare more visible.

### Where to start

- **Post-drive dashcam review.** Compare recordings from dim streets, parking areas, and depots. Save an enhanced PNG for discussion and keep the original recording as the source.
- **Camera benchmarking.** Compare the same captured frames across presets. Include backlit scenes, headlamp glare, reflective surfaces, and examples where the original is clearer.
- **Controlled integration trials.** Evaluate Raah on development hardware with recorded vehicle-camera feeds. Measure useful detail, highlight clipping, noise, temporal flicker, latency, and resource use before discussing integration.

### Work with AppD AI

1. **Scope the evaluation.** Tell us which camera or vehicle platform youâ€™re evaluating, the review workflow, and what details a reviewer needs to identify.
2. **Run a pilot.** Agree on representative clips, baseline settings, and success criteria. We can scope a side-by-side evaluation and document where processing helps, where it fails, and which settings are worth testing next.
3. **Plan integration and support.** If the pilot meets the agreed criteria, discuss paid engineering support for a review app, fleet tool, or development prototype. Integration scope, deliverables, and support terms are agreed separately.

Email [next@appd.ai](mailto:next@appd.ai?subject=Raah%20automotive%20camera%20evaluation) with the subject **Raah automotive camera evaluation**. Include your organization, camera or platform, and intended use. Please arrange a private transfer before sharing proprietary footage, identifiable recordings, or vehicle data. Try the browser demo at [raah.appd.ai](https://raah.appd.ai).

Commercial use is permitted under the [MIT License](https://github.com/aambrishtrikha-commits/raah-the-vision-in-fog/blob/main/LICENSE), subject to retaining the applicable copyright and permission notices. AppD AI evaluation and support are optional services.

Raah is offered for footage review and controlled evaluation. It has no automotive safety validation for use as a driving aid, in ADAS, or in vehicle control.

## Use and licensing in India

Raahâ€™s current browser app processes photos, video, and camera footage on the userâ€™s device. For this browser-based use in India, MeitY registration or prior approval is not required under the applicable schemes reviewed.

Commercial use is permitted under the [MIT License](LICENSE). Keep the applicable copyright and permission notices when redistributing the software. AppD AI offers optional paid evaluation, integration, and support.

Production in-vehicle deployment, particularly live driver assistance or vehicle control, requires a separate regulatory and safety review for the intended use.

[Read the licensing summary on raah.appd.ai](https://raah.appd.ai/use.html).

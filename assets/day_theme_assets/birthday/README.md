# Birthday artwork

Add `morning.webp`, `afternoon.webp`, `evening.webp`, and `night.webp` here. Use a 3:2 landscape composition, about 1600 × 1067 pixels, and up to 200 KB per file. See the [artwork guide](../README.md) for lighting and crop guidance.

Punch uses this artwork on the month and day saved in **Settings → Profile**, based on the device's local clock. Birthday artwork takes priority over holiday artwork for the matching time of day. When a birthday file is missing, Punch keeps the birthday greeting and uses its usual scenery.

After adding images, run `npm run release:sync` to include them in the app and its offline asset inventory. To preview a scene, run `npm run preview:date -- 01-12-2026 18:00`, set the birthday to December 1 in the preview's profile, and open **Punch**.

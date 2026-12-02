# Punchly holiday and birthday artwork

Each folder accepts four landscape WebP files. Use the exact names `morning.webp`, `afternoon.webp`, `evening.webp`, and `night.webp`. Aim for about **1600 × 1067 pixels**, a **3:2** composition, and no more than **200 KB per image**. Keep subjects readable in the center of the art, since the Punch card crops on narrow screens and fades the image behind text. Leave room for the dial and keep any lettering out of the artwork.

| File | Browser local time | Lighting |
|---|---|---|
| `morning.webp` | 05:00–11:59 | Warm early light and long, soft shadows |
| `afternoon.webp` | 12:00–16:59 | Clear daylight and stronger shadows |
| `evening.webp` | 17:00–19:59 | Warm dusk or blue hour with visible evening lamps |
| `night.webp` | 20:00–04:59 | Cool sky and warm accents near lamps or decorations |

| Occasion | Folder | When it appears |
|---|---|---|
| Makara Sankranti | [makara-sankranti](makara-sankranti/README.md) | Makara Sankranti, Makar Sankranti, Pongal, Makara Sankranti / Pongal |
| Republic Day | [republic-day](republic-day/README.md) | Republic Day |
| Independence Day | [independence-day](independence-day/README.md) | Independence Day |
| Maha Shivaratri | [maha-shivaratri](maha-shivaratri/README.md) | Maha Shivaratri, Maha Shivratri |
| Ramzan | [ramzan](ramzan/README.md) | Ramzan, Eid al-Fitr |
| Bakrid | [bakrid](bakrid/README.md) | Bakrid, Eid al-Adha |
| Good Friday | [good-friday](good-friday/README.md) | Good Friday |
| Onam | [onam](onam/README.md) | Onam |
| Ugadi | [ugadi](ugadi/README.md) | Ugadi |
| Labour Day | [labour-day](labour-day/README.md) | Labour Day, Labor Day, May Day |
| Dr. B.R. Ambedkar Jayanti | [ambedkar-jayanti](ambedkar-jayanti/README.md) | Ambedkar Jayanti, Dr. B.R. Ambedkar Jayanti |
| Ganesh Chaturthi | [ganesh-chaturthi](ganesh-chaturthi/README.md) | Ganesh Chaturthi |
| Gandhi Jayanti | [gandhi-jayanti](gandhi-jayanti/README.md) | Gandhi Jayanti |
| Dussehra | [dussehra](dussehra/README.md) | Dussehra, Dussehara, Vijayadashami, Vijayadashami / Ayudha Pooja |
| Deepavali | [deepavali](deepavali/README.md) | Deepavali, Diwali |
| Kannada Rajyotsava | [kannada-rajyotsava](kannada-rajyotsava/README.md) | Kannada Rajyotsava |
| Christmas | [christmas](christmas/README.md) | Christmas |
| New Year’s Day | [new-year](new-year/README.md) | January 1 in browser local time |
| Krishna Jayanti | [krishna-jayanti](krishna-jayanti/README.md) | Krishna Jayanti, Janmashtami, Sri Krishna Janmashtami |
| Scheduled Saturday | [saturday](saturday/README.md) | First and third Saturday holidays |
| Sunday | [sunday](sunday/README.md) | Sunday when it is outside Default workdays |
| Birthday | [birthday](birthday/README.md) | The month and day saved in Settings → Profile |

The supplied Christmas, Saturday, and Sunday PNG examples are preserved locally. Their optimized WebP copies are used by Punch. The asset inventory ignores the original flat PNGs. A named holiday or scheduled weekend without a matching file uses the generic holiday art. Optional leave artwork can appear on its date without changing whether that date is a working day.

Run `npm run release:sync` after adding files, and run `npm run release:check` before publishing. Punchly requests only the scene in use and caches a scene after it loads online. To check the Christmas evening art, run `npm run preview:date -- 25-12-2026 18:00` and open **Punch** in the preview.

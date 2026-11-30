# Punchly web traffic

The hosted app loads Cloudflare Web Analytics in a sandboxed frame with an opaque origin. The beacon measures frame visits and timing, and switching between Punchly tabs does not create a new visit. The frame has no access to punches, profile fields, or browser storage. Because Cloudflare accepts measurement requests from the approved site origin, Punchly forwards a bounded number of measurements from its own frame to the fixed collector and never returns a response to the frame. The main document and frame each have a separate content policy. The release generator hashes both inline startup scripts. [Cloudflare beacon privacy](https://developers.cloudflare.com/speed/observatory/rum-beacon/)

The **Settings → About & help → Website traffic** panel reads the deployed Worker's public **/stats** endpoint. It shows total page views and visits over the preceding seven days and when that window ended. The Worker caches the aggregate for 30 minutes in Cloudflare's cache. Its response carries counts and window metadata. It accepts a single fixed request and never forwards caller-supplied filters. [Cloudflare Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/)

## Connect the public counts

1. In Cloudflare, create a token with **Account → Account Analytics → Read**, scoped to the applicable account. The public beacon identifier is already in [wrangler.toml](../workers/traffic/wrangler.toml). [Cloudflare Analytics API authentication](https://developers.cloudflare.com/analytics/graphql-api/getting-started/authentication/api-token-auth/)
2. In the [Worker directory](../workers/traffic/), authenticate Wrangler with a deployment-capable Cloudflare login and run the commands below. Enter the values at the prompts. Store the API token in the Worker secret, and keep it out of the repository, frontend configuration, and chat. [Cloudflare Workers secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

   ```sh
   npx wrangler login
   npx wrangler deploy
   npx wrangler secret put CF_ACCOUNT_ID
   npx wrangler secret put CF_ANALYTICS_API_TOKEN
   ```

3. Open the deployed Worker URL with `/stats` appended. Confirm the JSON contains `pageViews`, `visits`, `periodDays`, and `asOf`. Put that HTTPS URL in the `endpoint` field of [config/traffic.json](../config/traffic.json), run `npm run release:sync` to update the content policy, and publish to GitHub Pages.
4. Open Punchly’s **Website traffic** panel and check the aggregate values. An empty endpoint shows the setup state. The panel can retain previously displayed totals through a temporary request failure.

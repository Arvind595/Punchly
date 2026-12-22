# Punchly web traffic

The hosted app loads Cloudflare Web Analytics in a sandboxed frame with an opaque origin. The beacon measures frame visits and timing, and switching between Punchly tabs does not create a new visit. The frame has no access to punches, profile fields, or browser storage. Because Cloudflare accepts measurement requests from the approved site origin, Punchly forwards a bounded number of measurements from its own frame to the fixed collector and never returns a response to the frame. The main document and frame each have a separate content policy. Clearing **Count my visits in the public traffic totals** in Settings saves `websiteAnalytics: false`, removes the frame, and stops the relay. Later visits do not load the frame. The release generator hashes both inline startup scripts. [Cloudflare beacon privacy](https://developers.cloudflare.com/speed/observatory/rum-beacon/)

The **Settings → About & help → Website traffic** panel reads the deployed Worker’s public **/stats** endpoint. The Worker’s **/badge.svg** renders the community card in the GitHub README. Both cover visits and page views over seven days of the `/Punchly/` path, plus seven daily and 24 hourly UTC buckets. The Worker caches complete aggregates for 30 minutes. If the details query fails, it serves the available totals and retries after a two-minute cache lifetime. The dashboard can use a different time range and bot filter, and GitHub may cache the card longer. [Cloudflare Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/)

Device type, operating system, browser, country, and referrer are grouped independently. Public results skip groups with fewer than five visits and chart buckets with fewer than five page views. Referrers are reported as fixed categories such as Google, GitHub, and Direct or unknown. Cloudflare Web Analytics reports visits and page views. Estimated distinct visitors are unavailable through this feed. [Web Analytics metrics](https://developers.cloudflare.com/web-analytics/data-metrics/high-level-metrics/)

## Connect the public counts

1. In Cloudflare, create an API token with **Account → Account Analytics → Read**, scoped to the applicable account. The Worker’s `CF_WEB_ANALYTICS_SITE_TAG` in [Wrangler configuration](../workers/traffic/wrangler.toml) is the **GraphQL site tag** that appears in the analytics dashboard URL. The **public beacon token** comes from the Install JS Snippet in Manage site and is configured in [web-traffic.js](../js/web-traffic.js), which passes it to the sandboxed frame. These two public identifiers can differ. The read-only API token is a separate Worker secret. [Cloudflare RUM identifiers](https://developers.cloudflare.com/api/terraform/resources/rum/) · [Cloudflare Analytics API authentication](https://developers.cloudflare.com/analytics/graphql-api/getting-started/authentication/api-token-auth/)
2. In the [Worker directory](../workers/traffic/), authenticate Wrangler with a deployment-capable Cloudflare login and run the commands below. Enter the values at the prompts. Store the API token in the Worker secret, and keep it out of the repository, frontend configuration, and chat. [Cloudflare Workers secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

   ```sh
   npx wrangler login
   npx wrangler secret put CF_ACCOUNT_ID
   npx wrangler secret put CF_ANALYTICS_API_TOKEN
   npx wrangler deploy
   ```

3. Open the deployed Worker URL with `/stats` appended. Confirm the JSON contains `pageViews`, `visits`, `periodDays`, and `asOf`. Put that HTTPS URL in the `endpoint` field of [config/traffic.json](../config/traffic.json), run `npm run release:sync` to update the content policy, and publish to GitHub Pages.
4. Open **/badge.svg** to verify the repository badge and check **Website traffic** in Punchly. If **/stats** returns HTTP 503, run `npx wrangler tail punchly-traffic` and request **/stats** again. The Worker logs a short diagnostic for missing bindings, rejected queries, or unavailable datasets. Update the secret bindings in Cloudflare if needed.

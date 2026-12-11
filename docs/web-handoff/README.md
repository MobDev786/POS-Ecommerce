# App link files for the storefront

These files let a phone open table QR links (`https://<site>/mt?q=...`) in the Buzztill mobile app instead of the browser:

- **Android:** `assetlinks.json` (App Links)
- **iOS:** `apple-app-site-association` (Universal Links)

The same files go on **both** sites:

- staging: `https://order.dakarpos.com`
- production: `https://orders.buzztill.com`

They already list both the staging and the production apps, on Android and on iOS:

| | Android package | iOS app ID |
|---|---|---|
| Staging app | `com.buzztill.ecommerce.staging` | `68G63ET53H.app.posmobile.buztillecommerce.staging` |
| Production app | `com.buzztill.ecommerce` | `68G63ET53H.app.posmobile.buztillecommerce` |

Each app only claims its own site (the staging app `order.dakarpos.com`, the production app `orders.buzztill.com`), so listing both apps on both sites is safe: you can ship one copy with every build of the web project. No per-environment step is needed.

## What to add to the web project

Copy the `.well-known` folder from here into the folder whose files are served as-is from the site root (`public/` in a Vite project). After a build it should look like this:

```
<site root>/.well-known/assetlinks.json              (replaces the existing one)
<site root>/.well-known/apple-app-site-association   (new; no file extension)
<site root>/.well-known/web.config                   (new; lets IIS serve the file above)
```

`web.config` tells IIS to serve extensionless files in that folder as `application/json`. Without it, IIS returns 404 for `apple-app-site-association`.

## Requirements

Both URLs, on both sites, must:

- return **200** directly over HTTPS, with no redirect (http→https and www are redirects too);
- be sent as `Content-Type: application/json`;
- be public, with no login or cookie wall;
- not be served from the SPA fallback (`index.html`). The current `assetlinks.json` is served correctly, so the existing rewrite rules already leave real files alone.

## Check after deploying

Run for each site:

```bash
curl -i https://order.dakarpos.com/.well-known/assetlinks.json
curl -i https://order.dakarpos.com/.well-known/apple-app-site-association
curl -i https://orders.buzztill.com/.well-known/assetlinks.json
curl -i https://orders.buzztill.com/.well-known/apple-app-site-association
```

Each should show `HTTP/1.1 200 OK`, `Content-Type: application/json`, and the file's JSON.

Google's and Apple's own checks (each can take a few minutes to pick up a change, and Apple's CDN up to a day):

- Android: `https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://orders.buzztill.com&relation=delegate_permission/common.handle_all_urls`
- iOS: `https://app-site-association.cdn-apple.com/a/v1/orders.buzztill.com`

Swap in `order.dakarpos.com` to check staging.

## When these files change

The mobile team will send a new version when:

- the production Android app gets its Play Store signing key (a new fingerprint is added);
- an app's bundle ID or package name changes.

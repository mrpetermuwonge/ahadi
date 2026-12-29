# The Ahadi Android app (APK)

**Most people do not need it.** "Install app" in the browser gives the same app, takes one tap, and updates itself. An APK
helps only where people pass app files to each other, or later for Google Play.

The APK is a small shell that opens the Ahadi website full screen (a *Trusted Web Activity*). Website changes appear in it
at once. A new APK is needed only when the icon, the name or the Android version it targets changes.

## Already done in Ahadi
- Icons, manifest and the start page `/start`.
- `/.well-known/assetlinks.json`, which tells Android the app belongs to the site. Empty until you add the fingerprint.
- `/download` page. Shows the file, version, size, date and checksum once `versioning/app.json` has them.
- "Update the Ahadi app" message inside the app when a newer APK is listed.

## What only the owner can do
The app is signed with a key. **Whoever has the key can publish updates as Ahadi**, so create it on your own computer.
Never put the key or its passwords in GitHub, a chat or an email. Keep two backups in different safe places: without the
key, existing users must uninstall and install again.

1. Do this after the public address works, because the address is built into the app.
2. Install Node.js, then: `npm i -g @bubblewrap/cli`
3. In a new empty folder **outside** the Ahadi folder:
   `bubblewrap init --manifest https://ahadipledges.com/manifest.webmanifest`
   (let it download the Java and Android tools it asks for)
   - Application ID: `com.ahadipledges.app`
   - Start URL: `/start?shell=1.0`
   - Version name `1.0`, version code `1`
   - Signing key: let it create one, and write the two passwords down safely
4. `bubblewrap build` makes `app-release-signed.apk`.
5. `bubblewrap fingerprint list` (or `keytool -list -v -keystore android.keystore`) shows the SHA-256 fingerprint. Put it in
   `wrangler.jsonc` as `ANDROID_CERT_SHA256`. The fingerprint is public; the key is not.
6. Attach the APK to a GitHub release and fill in `apk` in `versioning/app.json`:
   `{ "version": "1.0", "url": "https://…", "size": "1.2 MB", "date": "…", "sha256": "…" }`
   Checksum on Windows: `certutil -hashfile app-release-signed.apk SHA256`
7. Install it on a phone. An address bar at the top means the fingerprint or the address does not match.

On the locked test site `/.well-known/assetlinks.json` must be readable without login: add a *Bypass* rule for that path
in Cloudflare Access.

For the next APK: raise both version numbers and the `shell=` number, build with the **same key**, update `app.json`.

## Google's developer check
Google now requires apps on certified Android phones to come from a developer whose identity it has verified. It started in
four countries on 30 September 2026 and is going worldwide in 2027, in stages. Uganda has no published date yet.
Before sharing an APK widely, register at developer.android.com/developer-verification: a full account costs a one-time
$25 and needs ID. Without it, people see extra warnings and waiting time, or cannot install. Checked on 29 December 2026;
look again before you publish.

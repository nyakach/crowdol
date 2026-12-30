# crowdol.com

The Crowdol website, built on Netlify from this folder. Version is in `VERSION.json`.

## Deploy

Drag this whole folder onto the Deploys page of the site in Netlify (or connect it to Git). Netlify runs `npm run build`, which runs `generator/generate.mjs` and publishes `dist`.

## Set up the admin

The admin lives at `/admin/` and uses Firebase for sign-in and content.

### Firebase web settings in Netlify

In Netlify → Project configuration → Environment variables, add `FIREBASE_WEB_CONFIG` and paste the whole `firebaseConfig = { … }` block from Firebase (Project settings → General → Your apps) as its value. Leave "Contains secret values" unticked: these values are public, and the Firestore rules protect the data.

The `webconfig` function serves `/admin/config.js` with them, so a new deploy can never wipe them. Every other setting in that file (such as `OWNER_EMAILS`) still comes from `site/admin/config.js`.

### Other settings

Secrets, such as `FIREBASE_SERVICE_ACCOUNT` and `RESEND_API_KEY`, go in Netlify's environment variables with "Contains secret values" ticked. Never put them in this folder.

The Firestore rules are in `firestore.rules`: paste them into Firebase → Firestore Database → Rules and click Publish.

## Images from the old WordPress site

Posts and the Media page still use the old addresses, `/wp-content/uploads/…`. This site keeps its own copy of each of those files in Netlify Blobs (store `wp-uploads`). The `wp-uploads` function serves them from there.

1. In Netlify → Environment variables, add `WP_UPLOADS_ORIGIN` with the address where the old WordPress site still answers, such as `https://crowdol.com`. This is not a secret, so leave "Contains secret values" unticked. Redeploy.
2. In the admin, open **Media** and press **Copy old files**. It copies all of them and says how many it copied and how many it could not find.
3. You can then switch off the old WordPress hosting. The copies stay here, so `WP_UPLOADS_ORIGIN` is no longer needed.

Until you press the button, a file is copied the first time someone opens it. Videos over about 5.5 MB are not copied: they keep loading from the old site while it is up.

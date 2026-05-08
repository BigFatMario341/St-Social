# Saint Social

Student-only, Twitter-like microblog UI hosted on Netlify.

Shared feed posts are stored through Netlify Functions + Netlify Blobs, so new-account posts are visible to everyone on the same deployed site.
Account/session UI state is still stored in each browser's `localStorage`.

## Deploy to Netlify
1. Push this project to GitHub.
2. In Netlify, create a new site from that repository.
3. Build settings:
- Build command: *(leave empty)*
- Publish directory: `.`
4. Deploy.

Netlify will read `netlify.toml` and route `/api/*` to `netlify/functions/api.js`.

## Local development
1. Install dependencies: `npm install`
2. Start local dev server: `npm run dev`

## Data behavior
- Shared posts are persisted in Netlify Blobs.
- `data/social.json` is optional seed/static content and is not written at runtime.

# Compiled from Source website

The landing page for Compiled from Source's App Store apps. It's a plain static site with no build step and no frameworks: every page is a hand-written HTML file styled to look like a blue scanline terminal.

## Structure

```
index.html              home page: list of apps and general support
app-one/index.html      app page: about, features, support FAQ
app-one/privacy/        App One privacy policy
app-two/…               same layout for the second app
404.html                "no such file or directory" page
terminal.css            all styles
terminal.js             typed commands and the intro animation
favicon.svg
```

## App Store Connect URLs

Once the site is live at your domain, use these for each app:

| Field          | URL                                     |
| -------------- | --------------------------------------- |
| Support URL    | `https://<your-domain>/app-one/#support`|
| Privacy Policy | `https://<your-domain>/app-one/privacy/`|
| Marketing URL  | `https://<your-domain>/app-one/`        |

## Adding an app

1. Copy the `app-one/` folder to a new folder named after the app, e.g. `my-app/`.
2. In both `index.html` files inside the new folder, find and replace `app-one` → `my-app` and `App One` → `My App`. Also replace `App%20One` with `My%20App` (that's the app name inside the email subject line).
3. Fill in the tagline, description, features, FAQ, App Store link and privacy policy.
4. On the home page (`index.html`), copy one `<li class="app-card">` block for the new app.

## Replacing placeholders

Everything still to fill in is shown in amber as *(placeholder)*, or marked with a `TODO` comment in the HTML:

- App names, taglines, descriptions, features and FAQ answers.
- App Store links (`href="#"` on the "[ app store ]" buttons).
- The support email address (`support@example.com`).
- **Privacy policies**: each one is a template that assumes the app collects no data. Read every section and change it to match what the app actually does (for example analytics, network requests or in-app purchases), then delete the amber notice at the top.




## Preview locally

```bash
python3 .claude/serve.py
```

Then open http://localhost:8080.

## Hosting

The site works on any static host (GitHub Pages, Netlify, Cloudflare Pages). The 404 page links to `/`, so use a custom domain or a root `username.github.io` site; on a project subpath like `/compiled-from-source-website/`, its "cd ~" link would point to the wrong place.

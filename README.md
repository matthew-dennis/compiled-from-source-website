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

Everything still to fill in is shown as dim italic *(placeholder)* text, or marked with a `TODO` comment in the HTML. Search the HTML for `placeholder` and `TODO` to find them all:

- App names, taglines, descriptions, features and FAQ answers.
- App Store links (`href="#"` on the `[app store]` links).
- The support email address (`support@example.com`).
- **Icons**: the "A1"/"A2" tiles. Replace each `<span class="icon">` with `<img class="icon" src="app-one/icon.png" alt="">` on the home page, and `<span class="icon icon-lg">` with `<img class="icon icon-lg" src="icon.png" alt="">` on the app page. Use a square PNG, at least 128×128.
- **Screenshots**: put PNGs in `app-one/screenshots/` and replace each placeholder `<div class="shot-screen placeholder-screen" …>` with `<img class="shot-screen" src="screenshots/01-home.png" alt="…">`. Portrait iPhone screenshots fit the frames. Describe each one in its `alt` text for screen-reader users, and add or remove `<li>` items as needed.
- **Privacy policies**: each one is a template that assumes the app collects no data. Read every section and change it to match what the app actually does (for example analytics, network requests or in-app purchases), then delete the notice at the top.

## Preview locally

```bash
python3 .claude/serve.py
```

Then open http://localhost:8080.

## Hosting

The site works on any static host (GitHub Pages, Netlify, Cloudflare Pages). The 404 page links to `/`, so use a custom domain or a root `username.github.io` site; on a project subpath like `/compiled-from-source-website/`, its "cd ~" link would point to the wrong place.

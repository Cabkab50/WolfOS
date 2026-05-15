# WolfOS Demo Bundle

A self-contained, static, **single-profile** demo build of WolfOS — drop it
straight into your website folder and link to it.

## What's special about this build

- **Auto-logs in** as a "Demo User" — no activation, no splash, no PIN.
- **Account creation is disabled** — the *Add Account*, *Child Profile*, and
  *Sign in with WolfOS.com* buttons are hidden. Only the one demo profile exists.
- **Logout loops back in** — if a visitor signs out, the desktop comes right
  back. You can't get stuck on the login screen.
- **Looks identical** to full WolfOS 1.3 — rainbow cursor, right-click bar,
  every app, the whole thing.

## Drop-in deployment

This folder is a complete static site. Move it as-is into your website:

```
C:\Users\burks\Desktop\WolfOS Website\demo\        ← move this whole folder here
```

Then link to it from anywhere on the site:

```html
<a href="/demo/">Try the WolfOS demo</a>
<!-- or embed inline -->
<iframe src="/demo/" style="width:100%; height:80vh; border:0;"></iframe>
```

All asset paths inside `index.html` are **relative** (`./assets/...`), so it
works whether you host it at `/demo/`, `/wolfos-demo/`, or anywhere else.

## Local sanity check

You can open it in a browser locally too, but a simple file server is needed —
the build uses ES modules, which don't load from raw `file://`:

```sh
cd demo
python3 -m http.server 8080
# then open http://localhost:8080/
```

## How "demo mode" is triggered

Two ways, either works:

1. **Build-time flag** (what this folder uses) — built with
   `VITE_DEMO=1 vite build --outDir demo`, so demo mode is baked in. Visitors
   to `/demo/` always land in demo mode.
2. **Runtime flag** — adding `?demo=1` to any WolfOS URL also activates demo
   mode. Useful when you don't want a separate build.

## Rebuilding

From the WolfOS project root:

```sh
npm run build:demo
```

That re-runs the same Vite build into this folder. Move the updated folder to
the website when ready.

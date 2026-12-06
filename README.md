# 🏏 Howzat, Santa! 🎅

**Santa's bowling in the backyard. Tap to bat, chase your best score, but hit it over the fence and you're OUT!**

A quick Christmas cricket game for the browser, built with Angular and the HTML Canvas API. No sign-up, no downloads: it works on desktop and mobile.

### 👉 [Play it now: howzat-santa.web.app](https://howzat-santa.web.app)

![Howzat, Santa! game preview](public/og-image.png)

---

## How to play

1. Tap **Start**. Santa starts bowling.
2. Tap when the ball reaches your **bat** by the white crease.
3. The better your timing, the more runs you score:

| Timing    | Result                                                                                       |
| --------- | -------------------------------------------------------------------------------------------- |
| Perfect   | **FOUR!** 🔥 (but sometimes it goes over the fence: _"Into Gary's pool!"_ and you're OUT 😂) |
| Good      | 2 runs                                                                                       |
| Close     | 1 run                                                                                        |
| Too early | Practice swing: no penalty, swing again                                                      |
| Too late  | The ball gets past you: **BOWLED!**                                                          |

You have **3 wickets**. After each OUT, tap when you're ready for the next ball. The ball gets faster as your score goes up. Beat your best score, then share it and challenge your mates.

---

## Features

- 🎯 **Timing-based batting** with an Aussie backyard twist: _over the fence is OUT_
- 🏏 **Every tap swings the bat**, so you always see your tap register
- 📈 **Rising difficulty**: ball speed increases with your score
- ☝️ **OUT moment**: screen shake, the umpire's finger, then "Tap for next ball"
- 🔊 **Sound effects** generated in the browser (no audio files)
- 🏆 **Best score** saved on your device
- 📤 **One-tap sharing**: native share menu on mobile, copy to clipboard on desktop
- 📱 **Mobile-first**: instant touch input, no zoom or scroll on the game, sharp on high-resolution screens

---

## Tech stack

- **Angular 21** (standalone components, zoneless, signals, new `@if` control flow)
- **HTML Canvas 2D** for all game rendering
- **Pointer Events** for instant touch and mouse input
- **Web Audio API** for synthesised sound effects
- **Web Share API** and **Clipboard API** for sharing
- **localStorage** for the best score
- **Firebase Hosting** for deployment
- **TypeScript**, **CSS**

---

## Technical highlights

**Fixed-timestep game loop.** `requestAnimationFrame` runs at the screen's refresh rate, so on a 120Hz phone a naive loop runs the game twice as fast. The loop uses a time accumulator so game logic always updates exactly 60 times per second, while drawing runs as often as the screen allows. The game feels the same on every device.

**Reliable touch input, tuned from real-device testing.** The first version used `click`, which on iPhone arrives late and is dropped if the finger moves slightly. Switching to `pointerdown` made input instant, but recordings of real play showed players tap a little early, so the hit zone was recalibrated: the sweet spot sits where the ball visually reaches the bat, early taps become free practice swings instead of misses, and nothing blocks a follow-up tap. Every tap swings the bat, so players can always tell a missed shot from a missed tap.

**Audio that works on iPhone.** iOS only lets audio start from a `click`, not from `pointerdown`. Batting runs on `pointerdown` while a separate `click` handler creates (or resumes) the Web Audio context. Every sound (bat "tock", FOUR fanfare, OUT "wah-wah") is built from oscillators and gain envelopes, with no audio files.

**Signals in a zoneless app.** The game state that only the canvas uses is kept in plain class fields. The state the template needs (the share button and its label) is held in **signals**, so Angular re-renders only when that state actually changes, without Zone.js.

**Sharp canvas on high-DPI screens.** The canvas is rendered at 2× resolution (800×1200) and displayed at 400×600 with `ctx.scale(2, 2)`, so text stays crisp on phones without changing any game coordinates. The bat is drawn by hand rather than with the 🏏 emoji, because on iPhone that emoji includes a red ball that looks like the game ball.

**Shareable by design.** Open Graph and Twitter Card meta tags give the link a rich preview with a 1200×630 image on LinkedIn, WhatsApp, Facebook and X. A small version label in the corner makes it easy to confirm a phone isn't showing a cached build after a deploy.

---

## Run it locally

You need [Node.js](https://nodejs.org) (20.19 or later) and the [Angular CLI](https://angular.dev/tools/cli).

```bash
git clone https://github.com/niravprajapati3034/howzat-santa.git
cd howzat-santa
npm install
ng serve -o
```

The game opens at `http://localhost:4200`.

To test on a phone on the same Wi-Fi, run `ng serve --host 0.0.0.0` and open `http://<your-computer-ip>:4200` on the phone.

## Build and deploy

```bash
ng build
firebase deploy
```

The production build goes to `dist/backyard-cricket/browser`, which Firebase Hosting serves as a single-page app.

---

## Project structure

```
src/
├── index.html          # Page title, favicon and link-preview meta tags
├── styles.css          # Full-page background
└── app/
    ├── app.ts          # Root component
    └── game/
        ├── game.ts     # Game loop, batting logic, sound, sharing, drawing
        ├── game.html   # Canvas (pointer + click handlers) and share button
        └── game.css    # Layout and mobile touch settings
public/
└── og-image.png        # Link preview image (1200×630)
```

---

## Author

**Nirav Prajapati**: Full Stack Developer (Angular, NestJS) based in Melbourne.

[GitHub](https://github.com/niravprajapati3034)

Merry Christmas, and good luck against Santa! 🎄

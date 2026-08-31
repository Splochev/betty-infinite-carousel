# Infinite Scroll Carousel

Technical assessment for Betty — a scroll-only, truly infinite image carousel, built to work
identically for a dozen images or an arbitrarily large, paginated dataset.

```bash
npm install
npm run dev      # http://localhost:5173
```

`npm run build` (typecheck + production build) and `npm run start` (serve that build) both work
too. `npm run lint` runs oxlint, `npm test` runs the vitest suite (`npm run test:watch` for watch
mode) — see [Testing](#testing).

## Requirements checklist

| Requirement                                     | Where it's satisfied                                                                                                |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Works with images of different sizes/ratios       | Each item's box is sized from its own real aspect ratio via CSS `aspect-ratio` — see [The infinite loop](#1-the-infinite-loop-windowed-recycling) |
| Works on different screen sizes                   | Native scroll container + a measured, not guessed, track height; verified at 375px through 3440px — see [Requirements → decisions](#requirements--decisions) |
| Works on mobile and desktop                       | One pointer-driven drag implementation for mouse *and* touch, plus a wheel-remap for desktop mice — see [Scroll-only navigation](#3-scroll-only-navigation) |
| Works equally well at a dozen images or 1000+     | Constant-size DOM window regardless of dataset size, **and** the data itself is paginated in, not fetched all at once — see [Scaling to 1000+](#2-scaling-to-1000-and-beyond-paginated-data-loading) |
| Reusable                                          | `InfiniteCarousel` has zero knowledge of Picsum, routing, or this page layout — see [Project structure](#project-structure) |
| Navigation only by scroll                         | No arrow/dot controls anywhere in the markup — see [Requirements → decisions](#requirements--decisions)              |

Three live routes: `/` (12 images), `/thousand` (1000+), and `/dynamic` (type any image count and
any page size and watch the same pagination logic handle it live). The reusable component itself
is [src/components/organisms/InfiniteCarousel](src/components/organisms/InfiniteCarousel); the
pagination it's fed by is [src/hooks/useCarouselItems.ts](src/hooks/useCarouselItems.ts).

## Project structure

```
src/
  components/
    atoms/         Container, NavPill — smallest, style-only building blocks
    molecules/      PageHeader, PageNav, StatusMessage, CoreNumberField, ImageSourceToggle
    organisms/      InfiniteCarousel (the reusable component), CarouselSection
                     (fetches data via hooks/, wraps InfiniteCarousel with a title/description/status)
  layouts/           Layout.tsx — header + nav + <Outlet />, persistent across route changes
  pages/             GalleryPage.tsx (config-driven), DynamicGalleryPage.tsx (user-driven controls)
  hooks/             useCarouselItems, useMeasuredHeight, useDocumentTitle, useDebouncedNumber
  context/           ImageSourceContext.tsx — the picsum/fallback toggle's state, shared app-wide
  config/            galleries.ts — single source of truth for the two fixed gallery pages
  lib/               picsum.ts — fetches from Picsum, with a LoremFlickr fallback baked in
                     (see Resilience, below)
  test/              setup.ts — vitest/jest-dom wiring; tests themselves sit next to what they cover
  App.tsx            route definitions only, no markup — pages are route-level code-split via React.lazy
```

This is [atomic design](https://bradfrost.com/blog/post/atomic-web-design/) (atoms → molecules →
organisms → templates/pages), and it's more layering than a three-page demo strictly needs — the
point of doing it anyway is to show the shape I reach for once an app has more than one page and
is expected to grow, not because this particular repo demands it:

- **Routing is real, via `react-router-dom`**, not local `useState` toggling which section
  renders (which is what an earlier version of this demo did). `Layout` renders once and stays
  mounted across navigations (`<Outlet />` swaps only the page underneath it); each page is a
  distinct, code-split route (`React.lazy` + `Suspense`), so every URL is real, bookmarkable, and
  the browser's back/forward buttons work correctly for free.
- **`config/galleries.ts` is the single source of truth** for the two fixed gallery pages —
  `App.tsx`'s routes and `PageNav`'s nav pills both iterate the same array. Adding a third fixed
  gallery is one entry in that array, not a matching pair of edits in two different files that can
  quietly drift out of sync. `/dynamic` is a separate route precisely because it *isn't*
  config-driven — its whole point is user-supplied numbers.
- **`CarouselSection` (organism) owns the data fetching**, via the `hooks/` it calls — `GalleryPage`
  itself does nothing but pull a gallery's config, set the tab title, and hand the rest down, so
  the "this is a route" concern and the "this fetches and renders a carousel" concern stay in
  separate files. That's also why the hooks live in their own top-level `hooks/` folder rather than
  inside the one component that currently uses each — the next page that needs a measured-height
  container, a document title, or a debounced numeric input reuses them instead of duplicating the
  logic (`DynamicGalleryPage` already reuses `useDocumentTitle`, and both `CoreNumberField`
  instances on it share one `useDebouncedNumber`).
- **`InfiniteCarousel` itself doesn't know any of this exists** — it's still a self-contained,
  dependency-free component. Everything above it in the tree exists to route to it, fetch for it,
  and give it a title — the component itself only needs `items` (which may contain holes — see
  below) and `height`, plus optional `gap` / `className` / `onItemClick` / `onIndicesInView`, and
  has no idea Picsum, routing, or this page layout exist.

## Architecture

### 1. The infinite loop: windowed recycling

An infinite carousel needs to solve two things at once, and most naive implementations only solve
one: **looping** (scrolling past the last item leads back to the first, seamlessly) and **scaling**
(it has to behave identically for 12 images and for 1000+). A common shortcut — render the whole
list, and when the user scrolls to the end, silently jump `scrollLeft` back to the start —
technically loops, but renders every image up front, which is a non-starter at scale.

So this implementation treats it as **a fixed-size window over the data, not a rendering of the
data**. At any moment only `2 * overscan + 1` DOM nodes exist, regardless of whether the dataset
is 12 items or 100,000 (`overscan` is computed automatically, not caller-supplied — see
[Requirements → decisions](#requirements--decisions)). Each rendered "slot" holds a `dataIndex` computed with modulo arithmetic,
so it can represent any image in the set. As the user scrolls toward an edge, slots are recycled: a
few are dropped from the trailing side and a few new ones (continuing the index sequence) are added
on the leading side. The loop is real — you can scroll in one direction forever — not a
fixed-length track that resets.

**How recycling is triggered and kept invisible:**

- `checkRecycle()` compares `scrollLeft` against a threshold of one `clientWidth` from either end.
  It's called directly, synchronously, from every place `scrollLeft` can move: the wheel handler,
  the drag handler (mouse and touch alike — see [Scroll-only navigation](#3-scroll-only-navigation)),
  and a plain `scroll` listener as a catch-all (keyboard Home/End/PageUp/Down, etc.) —
  deliberately *not* driven only by that reactive `scroll` listener,
  because `scrollLeft` is clamped by the browser at its real min/max, and a browser only fires
  `scroll` when the value actually changes. A purely reactive recycle can never fire again once a
  fast input outruns it and hits that clamp — a hard, permanent stop. Checking from inside the
  input handlers themselves closes that gap: it can't be outrun, because it re-evaluates on every
  single input, clamped or not.
- Recycling changes the DOM without the user asking to move, so the newly added/removed content's
  width is compensated into `scrollLeft` inside `useLayoutEffect` — which runs after the DOM
  mutates but before the browser paints, so the correction is invisible. That width math is
  possible without measuring the DOM because each item's box width is
  `trackHeight * (intrinsicWidth / intrinsicHeight)`, deterministic from data, not layout — which
  is also why the data source is asked for each image's real width/height up front.
- The drag handler applies each pointer move as a delta from the *previous* pointer position, not
  an absolute position captured once at `pointerdown` — an absolute formula would re-assert a stale
  `scrollLeft` after a mid-drag recycle, undoing the correction and visibly yanking content back.
- `checkRecycle` is guarded so at most one recycle is ever in flight (see
  [Bugs found and fixed](#bugs-found-and-fixed-during-development) — this guard exists because of
  a real bug, not by design from the start).

### 2. Scaling to 1000+ (and beyond): paginated data loading

Windowing the *DOM* isn't the whole story — the very first version of this project fetched all
`count` images' metadata from Picsum up front, in one burst of parallel requests, before rendering
anything. That's a reasonable simplification for a demo with a literal, fixed `count`, but it's the
wrong architecture for anything actually open-ended: it means a slow start (every request has to
land before the first image can show), and memory/request count that scales with the *requested*
total instead of with what's actually ever going to be on screen.

`useCarouselItems` fixes that: `items` is a full-length array with **holes** —
`(CarouselItem | undefined)[]` — populated page by page as the carousel actually needs the data,
not all at once.

- `InfiniteCarousel` reports which `dataIndex`es are currently mounted via an `onIndicesInView`
  callback, fired on mount and after every recycle. `ensureIndicesInView` turns each index into the
  Picsum page it lives on and fetches that page — plus the page one further in whichever direction
  is being approached, so a scroll that reaches a page boundary almost always finds the next page
  already warm. In-flight and already-cached pages are tracked (`pagesLoading`, `loadedPages`) so
  the same page is never requested twice.
- The very first paint needs **two** pages, not one: the initial window is centered on index 0 with
  a symmetric buffer on both sides, so index 0's "left neighbor" wraps to `count - 1` immediately —
  the first DOM window straddles both ends of the list before the user has scrolled at all. Page 1
  and the *last* page are both required before the first render.
- `InfiniteCarousel` refuses to recycle into an index whose data hasn't arrived yet — it bails out
  and quietly retries on the next scroll input, or as soon as `items` updates with the data it was
  waiting on (a `useEffect` re-runs `checkRecycle` whenever `items` changes). Combined with the
  "keep one page warm ahead" prefetch above, the recycle safety margin (needing a few
  viewport-widths of buffer — see below) doubles as the network's lead time: by the time a user
  scrolls far enough to actually need an unloaded page, there have usually been several recycle
  cycles' worth of warning to fetch it.
- Picsum's real catalog can be smaller than a requested `count` (true today at 993 photos) — its
  list endpoint just answers a short final page, then empty ones after. Whichever page first comes
  back shorter than requested narrows the *effective* count, and since that page is always one of
  the two required initial ones, the correction lands before the first paint instead of truncating
  a gallery the user is already mid-scroll through.
- A generation counter (`requestId`) invalidates in-flight requests when `count`/`pageSize`/
  `imageSource` change (exactly what happens on `/dynamic` as you type, or when the Picsum/
  LoremFlickr toggle is flipped — see [Resilience](#4-resilience-surviving-a-picsum-outage)) — a
  slow, stale response can't land after the user has already reconfigured and clobber state that no
  longer applies.
- `/dynamic` (`DynamicGalleryPage.tsx`) exists specifically to demonstrate this isn't hardcoded to
  12/1000: two debounced number inputs (`useDebouncedNumber`, 500ms) let you set an arbitrary
  `count` and `pageSize` live, feeding the exact same `CarouselSection` → `useCarouselItems` path.
  `pageSize` is clamped to Picsum's own server-side cap (`MAX_PAGE_SIZE = 100`, `lib/picsum.ts`) —
  the API silently truncates a larger `limit` instead of erroring, which would otherwise look
  exactly like a short final page and falsely truncate the gallery.

### 3. Scroll-only navigation

- The track is a native `overflow-x: auto` flex row — trackpad scrolling and momentum come for
  free from the browser.
- **Plain vertical mouse-wheel input is remapped to horizontal scroll.** Without it, a
  horizontal-only carousel is unusable to anyone without a trackpad, which is most desktop mice.
  Diagonal/trackpad input that already has real horizontal delta is left alone.
- **One Pointer Events–driven drag implementation handles both mouse and touch.** The scrollbar is
  hidden (`scrollbar-width: none`), so click-and-drag is the only mouse affordance for scrolling;
  `setPointerCapture` keeps the drag going even if the cursor/finger leaves the element mid-gesture,
  and a drag that moved more than a few pixels swallows the single `click`/tap event that follows
  it, so `onItemClick` doesn't misfire on whatever was under the pointer at release. Touch used to
  fall back to the browser's own native panning instead of this handler — see
  [Bugs found and fixed](#bugs-found-and-fixed-during-development) for why that had to change.
- No arrow or dot controls anywhere in the markup, and no custom keyboard "arrow key = next slide"
  behavior either, since the brief calls out arrows specifically — the container is still a
  focusable region, so standard scroll-container keyboard behavior (Tab, Page Up/Down, Home/End)
  works via the browser's own handling.

### 4. Resilience: surviving a picsum outage

Picsum.photos isn't always up. Its `/v2/list` endpoint occasionally fails at the Cloudflare edge
with a `522` before ever reaching its origin — and because that error page carries no
`Access-Control-Allow-Origin` header, the browser reports it to JS as an opaque CORS error, not a
5xx, so it can't be distinguished from a genuine network/config problem by status code alone. A
gallery that just shows an error message every time Picsum happens to be flaky is a worse
experience than one that quietly recovers.

`lib/picsum.ts`'s `fetchPicsumPage` handles this in two layers:

- Any failure — a non-`ok` response, a rejected fetch (the CORS case above), or the request simply
  hanging — falls back to `fetchFallbackPage`, which synthesizes placeholder photos backed by
  [LoremFlickr](https://loremflickr.com/) instead. It needs no list call of its own (just a handful
  of fixed aspect ratios cycled locally), so unlike Picsum it can't fail the same opaque way.
- A hanging request doesn't get to fail slowly: an `AbortController` on a 2-second timer cancels it,
  so a dead connection can't leave the carousel stuck on "Loading…" indefinitely.

This is opt-out, not just automatic: `ImageSourceContext` (`context/ImageSourceContext.tsx`) holds
a single app-wide `"picsum" | "fallback"` choice, surfaced as a small toggle in the header
(`ImageSourceToggle`) and threaded into `useCarouselItems` → `fetchPicsumPage`'s third argument.
Picking "LoremFlickr" explicitly skips straight past Picsum and the 2-second timeout entirely —
useful for demoing the fallback path (or working around an outage) without waiting one out.
`CarouselSection` only shows its "picsum.photos is unavailable…" warning banner when the fallback
kicked in *automatically* while still set to "picsum" — an intentional LoremFlickr pick isn't an
error state, so it stays quiet.

## Requirements → decisions

- **Different sizes/aspect ratios** — no cropping to a fixed box. Each item's height is fixed
  (the track height) and width is derived from the image's real aspect ratio via CSS
  `aspect-ratio`, so a portrait and a panorama sit naturally side by side.
- **Different screen sizes / mobile & desktop** — `height` is a required prop, not something the
  component guesses at internally: this app's pages measure whatever layout space is actually
  available (`useMeasuredHeight`, a `ResizeObserver` under the hood) and pass that in, so the track
  fits the viewport at any size without ever growing the page its own scrollbar.
- **Reusable** — the rendered window size (`overscan`, internally) is never a small fixed count:
  `checkRecycle` needs a few viewport-widths of buffered content on top of a bare minimum, and once
  the carousel started spanning the full page width, a small fixed default could fall short on a
  wide monitor. `getOverscan` raises it using the actual viewport width and the items' average
  aspect ratio (`getAverageItemWidth`), so it can't fall into that trap regardless of how the caller
  sizes or places the component (see [Bugs found and fixed](#bugs-found-and-fixed-during-development)).
  This used to be a caller-tunable `bufferSize` prop; it's fully automatic now, which is also why
  that prop is still declared on `InfiniteCarouselProps` but no longer read anywhere (see
  [Known trade-offs](#known-trade-offs--limitations)).

## Bugs found and fixed during development

Kept here deliberately, as a record of what actually broke and why — this is what I'd walk through
in the technical discussion.

1. **A single large scroll input could permanently freeze the carousel at an edge.** Recycling was
   originally triggered only by reacting to the native `scroll` event. But `scrollLeft` is clamped
   by the browser at the container's real min/max, and a browser only fires `scroll` when the value
   *changes* — so a fast wheel/drag input that outran the recycle buffer and hit that clamp would
   never fire another `scroll` event, and recycling could never run again: a hard, permanent stop.
   Fixed by checking `checkRecycle()` directly and synchronously inside every input handler that
   can move `scrollLeft` (wheel, drag, touch), not only reactively — it can't be outrun, because it
   re-evaluates on every single input regardless of whether the value actually changed.

2. **Drag scrolling stacked many recycles into one jarring jump.** A fast drag fires `pointermove`
   many times before React actually commits the state from a recycle. My first attempt at guarding
   against this checked the wrong flag — `pendingScrollDelta`, which is only written *inside* the
   `setSlots` updater, i.e. only once React gets around to calling it, not synchronously when the
   recycle is requested — so the guard never actually blocked anything, and a dozen recycles' worth
   of `scrollLeft` compensation would land in one lump jump instead of a smooth step-by-step (the
   "scrolls 10 times, then it sets" glitch). Fixed with a separate flag set synchronously the
   instant a recycle is requested, cleared only once the compensating `useLayoutEffect` has
   actually run — reproduced the original bug on demand (30 stacked recycles, a ~4500px jump) and
   confirmed the fix holds under an even more extreme synthetic burst (200 events, 2 legitimately
   needed, properly-paced recycles).

3. **The carousel could oscillate — scroll a little, and it flips back and forth forever.**
   `checkRecycle`'s threshold reserves one viewport-width of buffer on each side, so the *total*
   rendered window has to stay comfortably wider than three viewport-widths, or the "near start"
   and "near end" zones overlap: recycling toward one edge lands somewhere that also reads as near
   the *other* edge, which immediately recycles back, forever, from a single small scroll. This hit
   once the carousel became full-page-width with a height cap (short → narrow items): a fixed
   buffer default was no longer enough on a wide monitor. Fixed with `getOverscan`, which raises the
   overscan using the actual viewport width and items' average aspect ratio (`getAverageItemWidth`)
   — never below the caller-agnostic minimum, capped (`MAX_OVERSCAN`) so a pathological case can't
   balloon the DOM.

4. **The fix for #3 reintroduced the same oscillation, for a subtler reason.** The recycle chunk
   size used to scale with the overscan itself, so as the buffer above grew for wide viewports, each
   individual recycle's `scrollLeft` compensation grew right along with it — completely cancelling
   out the safety margin that fix was supposed to add. A single recycle's compensation is sized by
   whichever *specific* items get swapped, not the average, and Picsum images vary in aspect ratio
   a lot; with a large chunk, one recycle could remove/add several unusually wide images at once and
   overshoot clear past the middle into the *opposite* edge's trigger zone. Confirmed by tracing
   slot IDs during a drag: `recycleToEnd` and `recycleToStart` firing back-to-back, alternating
   every single step. Fixed by decoupling the two — `RECYCLE_CHUNK` is now a small fixed constant
   (1 item), independent of however large the overscan scales — and by widening `getOverscan`'s
   target margin (6x viewport width, not just over the bare-minimum 3x) to leave headroom for that
   per-item variance.

5. **Native touch scrolling fought the recycle logic on mobile, causing visible jank.** The track
   originally relied on the browser's own touch panning (plain `overflow-x: auto`, no `touch-action`
   set) — real scrolling and momentum for free, but the browser's native scroll and the JS-driven
   `scrollLeft` compensation from recycling (see [above](#1-the-infinite-loop-windowed-recycling))
   are two different systems fighting over the same property mid-gesture, especially on iOS where
   native touch scrolling runs on its own compositor thread ahead of JS. The fix already existed for
   mouse: a manual Pointer Events–driven drag with its own `scrollLeft` writes, synchronous with the
   recycle compensation instead of racing it. Extending that to touch turned out to need only two
   changes — `onPointerDown`'s mouse-only gate had to admit touch/pen pointers, and
   `touch-action: pan-y` in the CSS had to tell the browser to stop claiming horizontal touch
   gestures at all (vertical page scroll still passes through), so `pointermove` actually receives
   them instead of native scroll consuming the gesture first. Confirmed with a simulated touch drag
   dispatched via CDP (`Input.dispatchTouchEvent`): `scrollLeft` moved by the same delta as the
   simulated swipe, matching the existing mouse-drag behavior.

6. **The "active item" highlight looked like the carousel was snapping to center.** It used to
   scale the current item up (`transform: scale(1)` vs `scale(0.9)` for the rest). Scaling a flex
   item paints it smaller than its own layout box, centered within it via `transform-origin` — so
   as the active item changed during completely ordinary scrolling (recalculated continuously, not
   just on recycle), an image's edges would visibly grow outward or shrink inward toward its own
   center. Confirmed by comparing each item's rendered `getBoundingClientRect().width` against its
   real layout width: a 90%-scaled item was consistently ~10% narrower than its own box — which
   reads exactly like "the image returns toward the center," because that's literally what scaling
   down toward the center is. Fixed by dropping the scale transform entirely, keeping only
   opacity/saturation for the highlight, which changes how an item looks without moving its edges.

## Performance

Checked in Chrome DevTools' Lighthouse and the Performance panel (Core Web Vitals overlay): scores
of **98+/100**, with every flagged metric green — LCP, CLS, INP/TBT included. A few of the
architectural choices above are directly why:

- **Zero cumulative layout shift** is close to a natural consequence of the design, not something
  bolted on: every item's box is sized from its real `aspect-ratio` before its image ever starts
  downloading (that's the same width math recycling depends on — see
  [above](#1-the-infinite-loop-windowed-recycling)), so nothing on the page resizes once its image
  loads.
- **A small, constant DOM window** (a few dozen nodes, regardless of whether the gallery is 12
  images or unbounded) keeps style/layout recalculation cheap on every scroll and recycle, instead
  of scaling with dataset size.
- **Route-level code-splitting** (`React.lazy` + `Suspense` per page in `App.tsx`) keeps the
  initial JS payload to just what the landing route needs.
- **Paginated data loading** (see [above](#2-scaling-to-1000-and-beyond-paginated-data-loading))
  means the 1000-image and `/dynamic` routes don't block on — or pay the memory/network cost of —
  data far outside what's actually ever rendered.
- Every offscreen `<img>` carries `loading="lazy"` / `decoding="async"`, so image decode work stays
  off the critical path for whatever isn't currently in the DOM window.

## Testing

`npm test` (or `npm run test:watch`) runs the [vitest](https://vitest.dev/) suite —
[@testing-library/react](https://testing-library.com/react) for the hook/component tests, jsdom as
the environment. Config lives in `vitest.config.ts` at the repo root; shared setup
(`@testing-library/jest-dom` matchers) is in `src/test/setup.ts`. Tests sit next to what they cover
rather than in a parallel `__tests__` tree.

Covered: `lib/picsum.ts` (the success/non-ok/rejected/timeout/explicit-fallback branches from
[Resilience](#4-resilience-surviving-a-picsum-outage), plus both `toCarouselItem` src-building
paths), `useCarouselItems` (mandatory-page gating, no duplicate fetches for overlapping neighbor
pages, error propagation, the fallback-source flag, resetting on `count` changes), the three small
hooks (`useDebouncedNumber`, `useDocumentTitle`, `useMeasuredHeight`), and `InfiniteCarousel` itself
(empty state, loaded-vs-placeholder rendering, click vs. drag-then-click suppression at the exact
drag threshold, `onIndicesInView` reporting).

One gotcha worth knowing if you extend the `InfiniteCarousel` tests: jsdom never actually lays
anything out, so `clientWidth`/`scrollWidth` default to `0` on every element. `checkRecycle` reads
those to decide "are we near an edge?", so with both stuck at `0` it concludes every render is at
the edge and recycles (unmounting slots) on the first simulated pointer move — invalidating whatever
DOM node a test was holding onto for no reason related to the actual behavior under test. The test
file stubs both to fixed, non-zero values so simulated drags land in a safe middle zone instead.
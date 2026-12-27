import assert from "node:assert/strict";
import { test } from "node:test";
import { getWarmPhotos, MAX_WARM_PHOTOS } from "../src/lib/image-warmup";
import { fitPhoto, keepInView, MAX_ZOOM, swipeStep, WHOLE_PHOTO, zoomAt } from "../src/lib/photo-zoom";
import { getShareAddress } from "../src/lib/share-address";

const screen = { width: 400, height: 800 };

test("fits a whole photo on the screen", () => {
  assert.deepEqual(fitPhoto({ width: 500, height: 1000 }, screen), { width: 400, height: 800 });
  assert.deepEqual(fitPhoto({ width: 800, height: 400 }, screen), { width: 400, height: 200 });
  assert.deepEqual(fitPhoto({ width: 0, height: 0 }, screen), screen);
});

test("keeps the pressed spot in place while zooming, within limits", () => {
  const spot = { x: 100, y: -50 };
  const view = zoomAt(WHOLE_PHOTO, 2, spot);
  // The part of the photo under the spot before is still under it after.
  assert.equal((spot.x - view.x) / view.scale, spot.x);
  assert.equal((spot.y - view.y) / view.scale, spot.y);
  assert.equal(zoomAt(view, 99, spot).scale, MAX_ZOOM);
  assert.equal(zoomAt(view, 0.2, spot).scale, 1);
});

test("never lets a photo be dragged off the screen", () => {
  const photo = { width: 400, height: 500 };
  assert.deepEqual(keepInView({ scale: 2, x: 900, y: 900 }, photo, screen), { scale: 2, x: 200, y: 100 });
  assert.deepEqual(keepInView({ scale: 1, x: 30, y: 30 }, photo, screen), { scale: 1, x: 0, y: 0 });
});

test("turns the photo after a long drag or a quick flick, and springs back otherwise", () => {
  assert.equal(swipeStep(-150, 0, 400), 1);
  assert.equal(swipeStep(150, 0, 400), -1);
  assert.equal(swipeStep(-30, -0.9, 400), 1);
  assert.equal(swipeStep(-30, 0.9, 400), 0);
  assert.equal(swipeStep(-30, 0, 400), 0);
});

test("fetches banners first, skips hidden things and repeats, and has a limit", () => {
  const photos = getWarmPhotos({
    layout: { hero: { banners: [{ desktopImage: "hero" }] }, trending: { enabled: false, image: "off" }, sectionOrder: ["hero"] },
    collections: [{ thumbnail: "secret", hidden: true, productIds: ["b"] }, { thumbnail: "cover", productIds: ["a"] }],
    products: [
      { id: "a", images: ["a1", "a2"] },
      { id: "b", image: "b1", status: "DRAFT" },
      { id: "c", image: "a1" },
    ],
  });
  const sources = photos.map(({ src }) => src);
  assert.equal(sources[0], "hero");
  assert.ok(["a1", "a2", "cover"].every((src) => sources.includes(src)));
  assert.ok(["secret", "off", "b1"].every((src) => !sources.includes(src)));
  assert.equal(new Set(photos.map(({ src, sizes }) => src + sizes)).size, photos.length);

  const products = Array.from({ length: 900 }, (_, i) => ({ image: `p${i}` }));
  assert.equal(getWarmPhotos({ layout: null, collections: [], products }).length, MAX_WARM_PHOTOS);
});

test("shares shop pages under the public address and leaves other links alone", () => {
  const origin = "http://localhost:8080";
  assert.equal(getShareAddress("/product/shirt?size=M", origin), "https://reevibes.com/product/shirt?size=M");
  assert.equal(getShareAddress("https://example.com/x", origin), "https://example.com/x");
});

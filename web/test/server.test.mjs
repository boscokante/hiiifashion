import test from "node:test"; import assert from "node:assert/strict";
import { isPublic, isID, kindOf, photosOf, readProduct } from "../../supabase/functions/hiiifashion/rules.js";
test("only ordinary public web pages can be fetched", () => {
  for (const ok of ["https://shop.example.com/a?b=1", "https://example.co.uk/"]) assert.ok(isPublic(ok), ok);
  for (const no of ["http://example.com", "https://localhost/", "https://127.0.0.1/", "https://169.254.169.254/latest", "https://[::1]/", "https://2130706433/", "https://0x7f.1/", "https://a.internal/", "https://x.supabase.co/", "https://u:p@example.com/", "https://example.com:8443/", "file:///etc/passwd", "nope", null]) assert.ok(!isPublic(no), String(no));
});
test("shop pages give a name, price and picture", () => {
  const ld = `<script type="application/ld+json">{"@graph":[{"@type":"Product","name":"Camp shirt &amp; tie","brand":{"name":"Acme"},"image":["/a.jpg"],"offers":{"price":"1,120.50"}}]}</script>`;
  assert.deepEqual(readProduct(ld, "https://shop.example.com/x/y"), { name: "Camp shirt & tie", brand: "Acme", price: 1120.5, image: "https://shop.example.com/a.jpg" });
  assert.deepEqual(readProduct(`<meta content='http://cdn.example.com/b.jpg' property='og:image'><meta property="og:title" content="Boots"><script type="application/ld+json">{bad</script>`, "https://e.example.com"), { name: "Boots", brand: "", price: 0, image: "https://cdn.example.com/b.jpg" });
  assert.equal(readProduct(`<meta property="og:image" content="https://127.0.0.1/x.jpg"><title>T</title>`, "https://e.example.com").image, "");
});
test("photo checks", () => { assert.equal(kindOf([0xff, 0xd8, 0xff]), "image/jpeg"); assert.equal(kindOf([60, 115, 118, 103]), ""); assert.ok(!isID("../x")); assert.ok(!isID("..")); assert.deepEqual(photosOf({ pieces: [{ photo: "a" }, {}], looks: [null, { photos: ["b"], board: [{ id: "c", photo: true }, { id: "d" }] }] }), ["a", "b", "c"]); });

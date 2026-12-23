import { test } from "node:test";
import assert from "node:assert/strict";
import { twinPath } from "../../src/i18n/index.ts";

test("language switch adds or removes /it and nothing else", () => {
  assert.equal(twinPath("en", "/"), "/it");
  assert.equal(twinPath("en", "/alps"), "/it/alps");
  // The Now archive: a word of each language (decision 0055).
  assert.equal(twinPath("en", "/now/archive"), "/it/now/archivio");
  assert.equal(twinPath("it", "/it/now/archivio"), "/now/archive");
  assert.equal(twinPath("en", "/photos/lisbon/tram-28"), "/it/photos/lisbon/tram-28");
  assert.equal(twinPath("it", "/it"), "/");
  assert.equal(twinPath("it", "/it/alps"), "/alps");
  assert.equal(twinPath("it", "/it/journal/page/2"), "/journal/page/2");
});

test("a slug that merely starts with 'it' is not mistaken for the prefix", () => {
  assert.equal(twinPath("it", "/it/italy"), "/italy");
  assert.equal(twinPath("en", "/italy"), "/it/italy");
});

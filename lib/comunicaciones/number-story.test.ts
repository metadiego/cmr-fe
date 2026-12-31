import { test } from "node:test";
import assert from "node:assert/strict";

import { numberStoryHeadlineKey, ringingExtensionsText } from "./number-story.ts";

test("numberStoryHeadlineKey: a known staff name uses the plain key", () => {
  assert.equal(numberStoryHeadlineKey("answered", "Ana"), "callcenter.numberStory.headline.answered");
  assert.equal(numberStoryHeadlineKey("called_back", "Ana"), "callcenter.numberStory.headline.called_back");
});

test("numberStoryHeadlineKey: no name falls back to the _unknown variant, only where the text names one", () => {
  assert.equal(numberStoryHeadlineKey("answered", null), "callcenter.numberStory.headline.answered_unknown");
  assert.equal(numberStoryHeadlineKey("called_back", undefined), "callcenter.numberStory.headline.called_back_unknown");
});

test("numberStoryHeadlineKey: a kind whose text never mentions a name never gets a variant", () => {
  assert.equal(numberStoryHeadlineKey("answered_later", null), "callcenter.numberStory.headline.answered_later");
  assert.equal(numberStoryHeadlineKey("unattended", null), "callcenter.numberStory.headline.unattended");
  assert.equal(numberStoryHeadlineKey("outbound", null), "callcenter.numberStory.headline.outbound");
});

test("ringingExtensionsText: joins extensions, dash when nothing rang", () => {
  assert.equal(ringingExtensionsText(["2201", "2203"]), "2201, 2203");
  assert.equal(ringingExtensionsText([]), "—");
});

import assert from "node:assert/strict";
import test from "node:test";

import { evaluateContent } from "../skills/wechat-official-account-creator/scripts/content-quality.mjs";

const validArticle = `---
title: "公园里的十分钟"
summary: "孩子蹲下来观察蚂蚁，我也终于停止催促。"
---

# 公园里的十分钟

昨天带孩子去公园，我一路都在催他快一点。后来，他蹲下来观察蚂蚁，一看就是十分钟。

我本来又想催他，可突然觉得：小孩不用每一分钟都有意义。那十分钟里，我们哪儿也没去，也没有完成什么。

后来我没有再催，只是站在旁边等。对他来说，这不是浪费时间，只是认真看一件自己感兴趣的小事。
`;

const brief = {
  thesis: "孩子不需要每一分钟都有意义",
  audience: "普通父母",
  mustKeepVerbatim: ["小孩不用每一分钟都有意义"],
  viewpointKeywords: ["没有再催"],
  forbiddenClaims: ["所有父母都应该放养孩子"],
  privacyExclusions: ["孩子正脸"],
  voiceStyle: "natural-story",
  layoutStyle: "warm",
};

test("quality gate passes an article that preserves the author's viewpoint", () => {
  const result = evaluateContent({ markdown: validArticle, brief });
  assert.equal(result.success, true);
  assert.equal(result.status, "passed");
});

test("quality gate fails when a required author sentence disappears", () => {
  const result = evaluateContent({
    markdown: validArticle.replace("小孩不用每一分钟都有意义", "孩子应该学会利用时间"),
    brief,
  });
  assert.equal(result.success, false);
  assert.ok(result.errors.some((error) => error.name.startsWith("mustKeep:")));
});

test("quality gate blocks a conclusion the author explicitly rejected", () => {
  const result = evaluateContent({
    markdown: `${validArticle}\n\n所有父母都应该放养孩子。`,
    brief,
  });
  assert.equal(result.success, false);
  assert.ok(result.errors.some((error) => error.name.startsWith("forbidden:")));
});

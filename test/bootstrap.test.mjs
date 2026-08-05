import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { bootstrap } from "../scripts/bootstrap.mjs";

test("bootstrap creates non-secret project configuration for an Agent", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "wechat-creator-bootstrap-"));
  try {
    const result = await bootstrap({ projectRoot: root, accountLabel: "测试公众号", account: "main", author: "测试作者" });
    assert.equal(result.secretsWritten, false);
    const publish = JSON.parse(await fs.readFile(path.join(root, ".wechat-publish/config.json"), "utf8"));
    const profile = JSON.parse(await fs.readFile(path.join(root, ".wechat-creator/profile.json"), "utf8"));
    assert.equal(publish.accountLabel, "测试公众号");
    assert.equal(publish.defaultAccount, "main");
    assert.equal(profile.displayName, "测试作者");
    assert.equal(JSON.stringify(publish).toLowerCase().includes("appsecret"), false);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("bootstrap dry-run and overwrite guard protect existing profiles", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "wechat-creator-bootstrap-"));
  try {
    const dryRun = await bootstrap({ projectRoot: root, dryRun: true });
    assert.equal(dryRun.dryRun, true);
    await assert.rejects(fs.access(path.join(root, ".wechat-publish/config.json")));
    await bootstrap({ projectRoot: root });
    await assert.rejects(bootstrap({ projectRoot: root }), (error) => error.code === "CONFIG_EXISTS");
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

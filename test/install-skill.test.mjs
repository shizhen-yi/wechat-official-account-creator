import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  installSkill,
  installTargets,
  parseInstallArgs,
} from "../scripts/install-skill.mjs";

test("installer resolves separate Codex and Claude Code skill locations", () => {
  const home = path.join(path.sep, "tmp", "creator-home");
  assert.deepEqual(installTargets("all", home), [
    { agent: "codex", target: path.join(home, ".codex", "skills", "wechat-official-account-creator") },
    { agent: "claude-code", target: path.join(home, ".claude", "skills", "wechat-official-account-creator") },
  ]);
});

test("installer requires an explicit agent and does not infer a target", () => {
  assert.throws(() => installTargets(undefined, "/tmp/home"), /--agent is required/);
  assert.throws(() => parseInstallArgs(["--agent", "unknown", "extra"]), /Unknown argument/);
});

test("dry-run reports targets without writing", async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), "wechat-skill-install-"));
  try {
    const result = await installSkill({ agent: "all", home, dryRun: true, force: false });
    assert.equal(result.targets.length, 2);
    assert.ok(result.targets.every((item) => item.action === "would-install"));
    await assert.rejects(fs.access(path.join(home, ".codex")));
    await assert.rejects(fs.access(path.join(home, ".claude")));
  } finally {
    await fs.rm(home, { recursive: true, force: true });
  }
});

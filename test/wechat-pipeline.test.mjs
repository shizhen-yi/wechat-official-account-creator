import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  buildConfirmationToken,
  execute,
  isValidPreviewRender,
  parseFrontmatter,
  prepareManifest,
  resolveConfig,
} from "../skills/wechat-official-account-creator/scripts/wechat-pipeline.mjs";

async function makeProject(name = "article") {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "wechat-official-account-creator-"));
  const publishDir = path.join(root, ".wechat-publish");
  await fs.mkdir(publishDir, { recursive: true });
  await fs.writeFile(path.join(root, "cover.png"), Buffer.from("fake-cover"));
  await fs.writeFile(path.join(root, "diagram.png"), Buffer.from("fake-diagram"));
  await fs.writeFile(path.join(root, "theme.css"), "p { color: #222; }\n");
  const articlePath = path.join(root, `${name}.md`);
  await fs.writeFile(articlePath, `---
title: "Test ${name}"
author: Zack
summary: A deterministic test article.
coverImage: cover.png
---

# Test ${name}

Body copy.

![diagram](diagram.png)
`);
  await fs.writeFile(path.join(publishDir, "config.json"), `${JSON.stringify({
    schemaVersion: 1,
    accountLabel: "Mock Account",
    defaultTheme: "mock-theme",
    defaultColor: "#C15F3C",
    defaultAuthor: "Zack",
    baoyuWechatApiScript: "/tmp/mock-baoyu/wechat-api.ts",
    themeSource: "theme.css",
    themeInstallTarget: ".wechat-publish/installed-theme.css",
    stateFile: ".wechat-publish/state.json",
    auditFile: ".wechat-publish/audit.jsonl",
    pollIntervalMs: 1,
    timeoutMs: 1000,
    massReconcileDelayMs: 1,
    requireRenderedPreview: false,
  }, null, 2)}\n`);
  await fs.writeFile(path.join(publishDir, "state.json"), '{"schemaVersion":1,"articles":{},"files":{}}\n');
  await fs.writeFile(path.join(publishDir, "audit.jsonl"), "");
  return { root, articlePath };
}

async function destroyProject(project) {
  await fs.rm(project.root, { recursive: true, force: true });
}

async function startMockWechat() {
  const requests = [];
  let failNextMassNetwork = false;
  let requireAdminForNextMass = false;
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const bodyText = Buffer.concat(chunks).toString("utf8");
    const body = bodyText ? JSON.parse(bodyText) : null;
    requests.push({ path: url.pathname, method: request.method, body });

    if (url.pathname === "/cgi-bin/message/mass/sendall" && failNextMassNetwork) {
      failNextMassNetwork = false;
      request.socket.destroy();
      return;
    }

    let result;
    switch (url.pathname) {
      case "/cgi-bin/stable_token":
        result = { access_token: "mock-access-token", expires_in: 7200 };
        break;
      case "/cgi-bin/user/get":
        result = { total: 1, count: 1, data: { openid: ["mock-openid"] }, next_openid: "" };
        break;
      case "/cgi-bin/draft/count":
        result = { total_count: 2 };
        break;
      case "/cgi-bin/draft/batchget":
        result = {
          total_count: 2,
          item_count: 2,
          item: [
            {
              media_id: "remote-draft-life",
              update_time: 1_720_000_000,
              content: {
                news_item: [{
                  article_type: "news",
                  title: "带孩子去公园",
                  author: "示例作者",
                  digest: "一次关于慢下来的生活记录",
                  content: body?.no_content ? "" : "<p>公园正文</p>",
                  thumb_media_id: "thumb-life",
                  need_open_comment: 1,
                  only_fans_can_comment: 0,
                }],
              },
            },
            {
              media_id: "remote-draft-ai",
              update_time: 1_720_000_100,
              content: {
                news_item: [{
                  article_type: "news",
                  title: "AI 工具复盘",
                  author: "示例作者",
                  digest: "一周使用体验",
                  content: body?.no_content ? "" : "<p>AI 正文</p>",
                  thumb_media_id: "thumb-ai",
                  need_open_comment: 1,
                  only_fans_can_comment: 0,
                }],
              },
            },
          ],
        };
        break;
      case "/cgi-bin/draft/get":
        result = {
          news_item: [{
            article_type: "news",
            title: body.media_id === "remote-draft-life" ? "带孩子去公园" : "远端草稿",
            author: "示例作者",
            digest: "草稿详情",
            content: "<p>完整远端正文</p>",
            thumb_media_id: "thumb-detail",
            need_open_comment: 1,
            only_fans_can_comment: 0,
          }],
          update_time: 1_720_000_200,
        };
        break;
      case "/cgi-bin/draft/update":
        result = { errcode: 0, errmsg: "ok" };
        break;
      case "/cgi-bin/freepublish/submit":
        result = { publish_id: "publish-1" };
        break;
      case "/cgi-bin/freepublish/get":
        result = {
          publish_id: body.publish_id,
          publish_status: 0,
          article_id: "article-1",
          article_detail: { count: 1, item: [{ idx: 1, article_url: "https://mp.weixin.qq.com/s/mock" }] },
        };
        break;
      case "/cgi-bin/message/mass/sendall":
        if (requireAdminForNextMass) {
          requireAdminForNextMass = false;
          result = { errcode: 89505, errmsg: "administrator confirmation required" };
        } else {
          result = { errcode: 0, errmsg: "send job submission success", msg_id: 42, msg_data_id: 43 };
        }
        break;
      case "/cgi-bin/message/mass/get":
        result = { msg_id: body.msg_id, msg_status: "SEND_SUCCESS" };
        break;
      default:
        response.writeHead(404, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ errcode: 404, errmsg: "not found" }));
        return;
    }
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify(result));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    requests,
    failNextMass() { failNextMassNetwork = true; },
    requireAdminForNextMass() { requireAdminForNextMass = true; },
    async close() { await new Promise((resolve) => server.close(resolve)); },
  };
}

async function prepareAndAdopt(project, mediaId) {
  const prepared = await execute({ action: "prepare", projectRoot: project.root, file: project.articlePath });
  const manifest = prepared.manifest;
  await execute({
    action: "adopt-draft",
    projectRoot: project.root,
    file: project.articlePath,
    mediaId,
    confirm: buildConfirmationToken("adopt-draft", manifest, { mediaId }),
  });
  return manifest;
}

test("frontmatter parser keeps simple publication metadata", () => {
  const parsed = parseFrontmatter("---\ntitle: 'Hello'\nauthor: Zack\n---\n# Body\n");
  assert.equal(parsed.data.title, "Hello");
  assert.equal(parsed.data.author, "Zack");
  assert.match(parsed.body, /# Body/);
});

test("real baoyu dry-run output is recognized as a successful preview", () => {
  assert.equal(isValidPreviewRender({
    articleType: "news",
    title: "Preview",
    htmlPath: "/tmp/preview.html",
    contentLength: 120,
    placeholderImageCount: 1,
  }), true);
  assert.equal(isValidPreviewRender({ success: true }), false);
});

test("prepare hashes article, assets, cover, and theme deterministically", async () => {
  const project = await makeProject("hash");
  try {
    const first = await execute({ action: "prepare", projectRoot: project.root, file: project.articlePath });
    const second = await execute({ action: "prepare", projectRoot: project.root, file: project.articlePath });
    assert.equal(first.manifest.bundleHash, second.manifest.bundleHash);
    assert.equal(first.manifest.assetCount, 2);
    await fs.writeFile(path.join(project.root, "diagram.png"), Buffer.from("changed-diagram"));
    const changed = await execute({ action: "prepare", projectRoot: project.root, file: project.articlePath });
    assert.notEqual(first.manifest.bundleHash, changed.manifest.bundleHash);
  } finally {
    await destroyProject(project);
  }
});

test("viewpoint brief bytes are part of the confirmed publication bundle", async () => {
  const project = await makeProject("brief-hash");
  try {
    const config = await resolveConfig({ projectRoot: project.root });
    const withoutBrief = await prepareManifest(project.articlePath, config);
    const briefPath = path.join(project.root, "brief.json");
    await fs.writeFile(briefPath, JSON.stringify({ thesis: "first viewpoint" }));
    const firstBrief = await prepareManifest(project.articlePath, config);
    await fs.writeFile(briefPath, JSON.stringify({ thesis: "changed viewpoint" }));
    const changedBrief = await prepareManifest(project.articlePath, config);
    assert.notEqual(withoutBrief.bundleHash, firstBrief.bundleHash);
    assert.notEqual(firstBrief.bundleHash, changedBrief.bundleHash);
  } finally {
    await destroyProject(project);
  }
});

test("required quality gate blocks preparation when brief.json is missing", async () => {
  const project = await makeProject("brief-required");
  try {
    const configPath = path.join(project.root, ".wechat-publish/config.json");
    const config = JSON.parse(await fs.readFile(configPath, "utf8"));
    config.requireQualityGate = true;
    await fs.writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`);
    await assert.rejects(
      execute({ action: "prepare", projectRoot: project.root, file: project.articlePath }),
      (error) => error.code === "MISSING_QUALITY_BRIEF",
    );
  } finally {
    await destroyProject(project);
  }
});

test("prepare creates action-scoped confirmation tokens", async () => {
  const project = await makeProject("confirmation-token");
  try {
    const prepared = await execute({
      action: "prepare",
      projectRoot: project.root,
      file: project.articlePath,
      intent: "draft-update",
      mediaId: "remote-draft-life",
      index: "1",
    });
    assert.equal(prepared.confirmation.action, "draft-update");
    assert.equal(prepared.confirmation.mediaId, "remote-draft-life");
    assert.equal(prepared.confirmation.index, 1);
    assert.equal(
      prepared.confirmation.token,
      buildConfirmationToken("draft-update", prepared.manifest, {
        mediaId: "remote-draft-life",
        index: 1,
      }),
    );
  } finally {
    await destroyProject(project);
  }
});

test("an external draft write requires a successful preview for protected projects", async () => {
  const project = await makeProject("preview-required");
  try {
    const configPath = path.join(project.root, ".wechat-publish/config.json");
    const config = JSON.parse(await fs.readFile(configPath, "utf8"));
    config.requireRenderedPreview = true;
    await fs.writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`);
    const prepared = await execute({
      action: "prepare",
      projectRoot: project.root,
      file: project.articlePath,
      intent: "draft",
    });
    await assert.rejects(
      execute({
        action: "draft",
        projectRoot: project.root,
        file: project.articlePath,
        confirm: prepared.confirmation.token,
      }),
      (error) => error.code === "RENDERED_PREVIEW_REQUIRED",
    );
  } finally {
    await destroyProject(project);
  }
});

test("prepare rejects remote images, active HTML, and unsupported cover formats", async () => {
  const project = await makeProject("unsafe-input");
  try {
    const original = await fs.readFile(project.articlePath, "utf8");
    await fs.writeFile(project.articlePath, `${original}\n![mutable](https://example.com/image.png)\n`);
    await assert.rejects(
      execute({ action: "prepare", projectRoot: project.root, file: project.articlePath }),
      (error) => error.code === "NON_LOCAL_ARTICLE_IMAGE",
    );

    await fs.writeFile(project.articlePath, `${original}\n<script>alert(1)</script>\n`);
    await assert.rejects(
      execute({ action: "prepare", projectRoot: project.root, file: project.articlePath }),
      (error) => error.code === "UNSAFE_ARTICLE_HTML",
    );

    await fs.writeFile(path.join(project.root, "cover.svg"), "<svg/>");
    await fs.writeFile(project.articlePath, original.replace("coverImage: cover.png", "coverImage: cover.svg"));
    await assert.rejects(
      execute({ action: "prepare", projectRoot: project.root, file: project.articlePath }),
      (error) => error.code === "UNSUPPORTED_COVER_IMAGE",
    );
  } finally {
    await destroyProject(project);
  }
});

test("connect remembers an account fingerprint without storing credentials or tokens", async () => {
  const project = await makeProject("connect");
  const mock = await startMockWechat();
  try {
    const result = await execute({
      action: "connect",
      projectRoot: project.root,
      account: "main",
      testMode: true,
      apiBaseUrl: mock.baseUrl,
    });
    assert.equal(result.connected, true);
    assert.equal(result.remoteDraftCount, 2);
    const state = JSON.parse(await fs.readFile(path.join(project.root, ".wechat-publish/state.json"), "utf8"));
    assert.equal(typeof state.accounts.main.fingerprint, "string");
    assert.equal(JSON.stringify(state).includes("mock-app-secret"), false);
    assert.equal(JSON.stringify(state).includes("mock-access-token"), false);
    assert.ok(mock.requests.some((request) => request.path === "/cgi-bin/draft/count"));
  } finally {
    await mock.close();
    await destroyProject(project);
  }
});

test("the first explicitly connected account becomes the reusable default", async () => {
  const project = await makeProject("connect-default");
  const mock = await startMockWechat();
  try {
    const connected = await execute({
      action: "connect",
      projectRoot: project.root,
      account: "main",
      testMode: true,
      apiBaseUrl: mock.baseUrl,
    });
    assert.equal(connected.defaultAccount, "main");
    const drafts = await execute({
      action: "drafts",
      projectRoot: project.root,
      testMode: true,
      apiBaseUrl: mock.baseUrl,
    });
    assert.equal(drafts.account, "main");
    const resolved = await resolveConfig({ projectRoot: project.root });
    assert.equal(resolved.defaultAccount, "main");
  } finally {
    await mock.close();
    await destroyProject(project);
  }
});

test("connected account alias refuses silently changed credentials", async () => {
  const project = await makeProject("connect-mismatch");
  const mock = await startMockWechat();
  try {
    const statePath = path.join(project.root, ".wechat-publish/state.json");
    await fs.writeFile(statePath, JSON.stringify({
      schemaVersion: 1,
      articles: {},
      files: {},
      drafts: {},
      accounts: { main: { key: "main", label: "Mock Account", fingerprint: "different-account" } },
    }));
    await assert.rejects(
      execute({
        action: "connect",
        projectRoot: project.root,
        account: "main",
        testMode: true,
        apiBaseUrl: mock.baseUrl,
      }),
      (error) => error.code === "ACCOUNT_BINDING_MISMATCH",
    );
  } finally {
    await mock.close();
    await destroyProject(project);
  }
});

test("draft inbox search indexes remote drafts and returns title matches", async () => {
  const project = await makeProject("draft-search");
  const mock = await startMockWechat();
  try {
    const result = await execute({
      action: "drafts",
      projectRoot: project.root,
      query: "公园",
      testMode: true,
      apiBaseUrl: mock.baseUrl,
    });
    assert.equal(result.totalCount, 2);
    assert.equal(result.matched, 1);
    assert.equal(result.drafts[0].mediaId, "remote-draft-life");
    const state = JSON.parse(await fs.readFile(path.join(project.root, ".wechat-publish/state.json"), "utf8"));
    assert.equal(Object.keys(state.drafts).length, 2);
    assert.ok(mock.requests.some((request) => request.path === "/cgi-bin/draft/batchget"));
  } finally {
    await mock.close();
    await destroyProject(project);
  }
});

test("draft-get fetches complete remote content for Agent editing", async () => {
  const project = await makeProject("draft-get");
  const mock = await startMockWechat();
  try {
    const result = await execute({
      action: "draft-get",
      projectRoot: project.root,
      mediaId: "remote-draft-life",
      testMode: true,
      apiBaseUrl: mock.baseUrl,
    });
    assert.equal(result.draft.articles[0].title, "带孩子去公园");
    assert.equal(result.draft.articles[0].content, "<p>完整远端正文</p>");
  } finally {
    await mock.close();
    await destroyProject(project);
  }
});

test("draft-update replaces the confirmed remote draft article in place", async () => {
  const project = await makeProject("draft-update");
  const mock = await startMockWechat();
  try {
    const prepared = await execute({ action: "prepare", projectRoot: project.root, file: project.articlePath });
    const result = await execute({
      action: "draft-update",
      projectRoot: project.root,
      file: project.articlePath,
      mediaId: "remote-draft-life",
      confirm: buildConfirmationToken("draft-update", prepared.manifest, {
        mediaId: "remote-draft-life",
        index: 0,
      }),
      articlePayload: {
        article_type: "news",
        title: "Updated draft",
        content: "<p>updated</p>",
        thumb_media_id: "thumb-updated",
        need_open_comment: 1,
        only_fans_can_comment: 0,
      },
      testMode: true,
      apiBaseUrl: mock.baseUrl,
    });
    assert.equal(result.draft.mediaId, "remote-draft-life");
    assert.equal(result.draftUpdate.status, "updated");
    const update = mock.requests.find((request) => request.path === "/cgi-bin/draft/update");
    assert.equal(update.body.media_id, "remote-draft-life");
    assert.equal(update.body.index, 0);
    assert.equal(update.body.articles.thumb_media_id, "thumb-updated");
    assert.ok(!mock.requests.some((request) => request.path === "/cgi-bin/draft/add"));
  } finally {
    await mock.close();
    await destroyProject(project);
  }
});

test("stale confirmation cannot adopt or submit a draft", async () => {
  const project = await makeProject("confirm");
  try {
    await assert.rejects(
      execute({
        action: "adopt-draft",
        projectRoot: project.root,
        file: project.articlePath,
        mediaId: "draft-media-id",
        confirm: "wrong-hash",
      }),
      (error) => error.code === "CONFIRMATION_REQUIRED",
    );
  } finally {
    await destroyProject(project);
  }
});

test("a confirmation cannot cross actions, targets, or audiences", async () => {
  const project = await makeProject("confirmation-scope");
  const mock = await startMockWechat();
  try {
    const manifest = await prepareAndAdopt(project, "draft-scope-media");
    const draftToken = buildConfirmationToken("draft", manifest);
    await assert.rejects(
      execute({
        action: "publish-only",
        projectRoot: project.root,
        file: project.articlePath,
        confirm: draftToken,
        testMode: true,
        apiBaseUrl: mock.baseUrl,
      }),
      (error) => error.code === "CONFIRMATION_REQUIRED",
    );

    const wrongTarget = buildConfirmationToken("publish-only", manifest, { mediaId: "other-draft" });
    await assert.rejects(
      execute({
        action: "publish-only",
        projectRoot: project.root,
        file: project.articlePath,
        confirm: wrongTarget,
        testMode: true,
        apiBaseUrl: mock.baseUrl,
      }),
      (error) => error.code === "CONFIRMATION_REQUIRED",
    );
    assert.ok(!mock.requests.some((request) => request.path === "/cgi-bin/freepublish/submit"));
    assert.ok(!mock.requests.some((request) => request.path === "/cgi-bin/message/mass/sendall"));
  } finally {
    await mock.close();
    await destroyProject(project);
  }
});

test("doctor reports an explicitly pinned npx Bun fallback without downloading it", async () => {
  const project = await makeProject("doctor-runtime");
  try {
    const result = await execute({
      action: "doctor",
      projectRoot: project.root,
      baoyuRuntime: "npx-bun",
    });
    assert.equal(result.baoyuRuntime, "npx-bun");
    assert.equal(result.baoyuRuntimeReady, true);
    assert.equal(result.baoyuRuntimeVersion, "1.3.14");
  } finally {
    await destroyProject(project);
  }
});

test("publish-only uses freepublish and verifies final status", async () => {
  const project = await makeProject("publish");
  const mock = await startMockWechat();
  try {
    const manifest = await prepareAndAdopt(project, "draft-publish-media");
    const result = await execute({
      action: "publish-only",
      projectRoot: project.root,
      file: project.articlePath,
      confirm: buildConfirmationToken("publish-only", manifest, { mediaId: "draft-publish-media" }),
      testMode: true,
      apiBaseUrl: mock.baseUrl,
      pollIntervalMs: "1",
      timeoutMs: "1000",
    });
    assert.equal(result.publish.status, "published");
    assert.deepEqual(result.publish.articleUrls, ["https://mp.weixin.qq.com/s/mock"]);
    assert.ok(mock.requests.some((request) => request.path === "/cgi-bin/freepublish/submit"));
    assert.ok(mock.requests.some((request) => request.path === "/cgi-bin/freepublish/get"));
    assert.ok(!mock.requests.some((request) => request.path === "/cgi-bin/message/mass/sendall"));
  } finally {
    await mock.close();
    await destroyProject(project);
  }
});

test("publish-and-mass is one path, targets all followers, and is idempotent", async () => {
  const project = await makeProject("mass");
  const mock = await startMockWechat();
  try {
    const manifest = await prepareAndAdopt(project, "draft-mass-media");
    const audience = await execute({
      action: "audience",
      projectRoot: project.root,
      testMode: true,
      apiBaseUrl: mock.baseUrl,
    });
    assert.equal(audience.totalFollowers, 1);

    const result = await execute({
      action: "publish-and-mass",
      projectRoot: project.root,
      file: project.articlePath,
      confirm: buildConfirmationToken("publish-and-mass", manifest, {
        mediaId: "draft-mass-media",
        audience: "all_followers",
      }),
      testMode: true,
      apiBaseUrl: mock.baseUrl,
      pollIntervalMs: "1",
      timeoutMs: "1000",
    });
    assert.equal(result.mass.status, "sent");
    const send = mock.requests.find((request) => request.path === "/cgi-bin/message/mass/sendall");
    assert.equal(send.body.filter.is_to_all, true);
    assert.equal(send.body.mpnews.media_id, "draft-mass-media");
    assert.equal(send.body.msgtype, "mpnews");
    assert.equal(send.body.clientmsgid.length, 32);
    assert.ok(!mock.requests.some((request) => request.path === "/cgi-bin/freepublish/submit"));

    const sendCount = mock.requests.filter((request) => request.path === "/cgi-bin/message/mass/sendall").length;
    const repeated = await execute({
      action: "publish-and-mass",
      projectRoot: project.root,
      file: project.articlePath,
      confirm: buildConfirmationToken("publish-and-mass", manifest, {
        mediaId: "draft-mass-media",
        audience: "all_followers",
      }),
      testMode: true,
      apiBaseUrl: mock.baseUrl,
    });
    assert.equal(repeated.idempotent, true);
    assert.equal(mock.requests.filter((request) => request.path === "/cgi-bin/message/mass/sendall").length, sendCount);
  } finally {
    await mock.close();
    await destroyProject(project);
  }
});

test("ambiguous mass result stops, then reconciles with the same clientmsgid", async () => {
  const project = await makeProject("reconcile");
  const mock = await startMockWechat();
  try {
    const manifest = await prepareAndAdopt(project, "draft-reconcile-media");
    mock.failNextMass();
    await assert.rejects(
      execute({
        action: "publish-and-mass",
        projectRoot: project.root,
        file: project.articlePath,
        confirm: buildConfirmationToken("publish-and-mass", manifest, {
          mediaId: "draft-reconcile-media",
          audience: "all_followers",
        }),
        testMode: true,
        apiBaseUrl: mock.baseUrl,
      }),
      (error) => error.code === "AMBIGUOUS_NETWORK_RESULT",
    );
    const firstSend = mock.requests.find((request) => request.path === "/cgi-bin/message/mass/sendall");
    const reconciled = await execute({
      action: "reconcile-mass",
      projectRoot: project.root,
      file: project.articlePath,
      confirm: buildConfirmationToken("reconcile-mass", manifest, {
        mediaId: "draft-reconcile-media",
        audience: "all_followers",
      }),
      testMode: true,
      apiBaseUrl: mock.baseUrl,
      pollIntervalMs: "1",
      timeoutMs: "1000",
    });
    assert.equal(reconciled.mass.status, "sent");
    const sends = mock.requests.filter((request) => request.path === "/cgi-bin/message/mass/sendall");
    assert.equal(sends.length, 2);
    assert.equal(sends[1].body.clientmsgid, firstSend.body.clientmsgid);
  } finally {
    await mock.close();
    await destroyProject(project);
  }
});

test("administrator protection pauses mass-send without downgrading to publish-only", async () => {
  const project = await makeProject("admin-protection");
  const mock = await startMockWechat();
  try {
    const manifest = await prepareAndAdopt(project, "draft-admin-media");
    mock.requireAdminForNextMass();
    const result = await execute({
      action: "publish-and-mass",
      projectRoot: project.root,
      file: project.articlePath,
      confirm: buildConfirmationToken("publish-and-mass", manifest, {
        mediaId: "draft-admin-media",
        audience: "all_followers",
      }),
      testMode: true,
      apiBaseUrl: mock.baseUrl,
    });
    assert.equal(result.status, "awaiting_admin_confirmation");
    assert.equal(result.requiresExistingChrome, true);
    assert.ok(!mock.requests.some((request) => request.path === "/cgi-bin/freepublish/submit"));
  } finally {
    await mock.close();
    await destroyProject(project);
  }
});

test("custom API base is blocked outside explicit test mode", async () => {
  const project = await makeProject("api-base");
  try {
    await assert.rejects(
      execute({
        action: "audience",
        projectRoot: project.root,
        apiBaseUrl: "http://127.0.0.1:1",
      }),
      (error) => error.code === "UNSAFE_API_BASE",
    );
  } finally {
    await destroyProject(project);
  }
});

test("test mode requires an explicit loopback mock API", async () => {
  const project = await makeProject("test-api-guard");
  try {
    await assert.rejects(
      execute({ action: "audience", projectRoot: project.root, testMode: true }),
      (error) => error.code === "MISSING_TEST_API_BASE",
    );
    await assert.rejects(
      execute({
        action: "audience",
        projectRoot: project.root,
        testMode: true,
        apiBaseUrl: "https://api.weixin.qq.com",
      }),
      (error) => error.code === "UNSAFE_TEST_API_BASE",
    );
  } finally {
    await destroyProject(project);
  }
});

test("portable config does not contain a developer-specific home directory", async () => {
  const project = await makeProject("portable");
  try {
    const config = await resolveConfig({ projectRoot: project.root });
    assert.equal(config.projectRoot, project.root);
    assert.equal(config.baoyuWechatApiScript, "/tmp/mock-baoyu/wechat-api.ts");
    assert.equal(JSON.stringify(config).includes(os.homedir()), false);
  } finally {
    await destroyProject(project);
  }
});

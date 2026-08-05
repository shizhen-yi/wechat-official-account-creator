# WeChat publishing contracts

Checked against current official WeChat documentation on 2026-08-04.

## Official endpoints

| Capability | Method and path | Success evidence |
|---|---|---|
| Access token | `POST /cgi-bin/stable_token` | `access_token` |
| Draft count | `GET /cgi-bin/draft/count` | `total_count` |
| List drafts | `POST /cgi-bin/draft/batchget` | `total_count`, `item[]` |
| Get draft | `POST /cgi-bin/draft/get` | `news_item[]` |
| Add draft | `POST /cgi-bin/draft/add` | `media_id` |
| Update draft article | `POST /cgi-bin/draft/update` | `errcode=0` |
| Publish draft | `POST /cgi-bin/freepublish/submit` | `publish_id`; this is not final success |
| Publish status | `POST /cgi-bin/freepublish/get` | `publish_status=0`, `article_id`, article URL |
| Mass-send all | `POST /cgi-bin/message/mass/sendall` | `msg_id`; this is not final success |
| Mass status | `POST /cgi-bin/message/mass/get` | `msg_status=SEND_SUCCESS` |
| Follower count | `GET /cgi-bin/user/get` | `total` |

Official documentation:

- [Publishing capability](https://developers.weixin.qq.com/doc/offiaccount/Publish/Publish.html)
- [Publish a draft](https://developers.weixin.qq.com/doc/service/api/public/api_freepublish_submit)
- [Query publication status](https://developers.weixin.qq.com/doc/service/api/public/api_freepublish_get)
- [Mass-send by filter](https://developers.weixin.qq.com/doc/service/api/notify/message/api_sendall.html)
- [Query mass-send status](https://developers.weixin.qq.com/doc/service/api/notify/message/api_massmsgget.html)
- [Get a draft](https://developers.weixin.qq.com/doc/service/api/draftbox/draftmanage/api_getdraft.html)
- [List drafts](https://developers.weixin.qq.com/doc/service/api/draftbox/draftmanage/api_draft_batchget.html)
- [Update a draft](https://developers.weixin.qq.com/doc/service/api/draftbox/draftmanage/api_draft_update.html)

## Draft inbox rules

- Bind an account alias to a non-secret hash of the configured AppID after a successful token and draft-capability check. Never store the AppSecret or access token in project state.
- Use `draft/batchget` with `no_content=1` for fast metadata indexing. Fetch full HTML only for a selected draft through `draft/get`.
- `draft/update` requires the matched `media_id`, the article `index`, and a complete `articles` object. Upload new body images and cover material before the update request.
- A changed local article, cover, author, account, comments setting, theme, or source URL creates a new `bundleHash` and requires a new content confirmation. Remote body images and active HTML are rejected before hashing.
- Do not expose or call `draft/delete` as an automatic maintenance operation.

## Single-path rule

Official `sendall` documentation says an `mpnews.media_id` may come from the Drafts API. When mass-send succeeds, a draft-sourced `media_id` becomes invalid and the backend draft is automatically removed.

Therefore:

- Publish-only: `draft media_id -> freepublish/submit -> freepublish/get`.
- Publish plus mass-send: `draft media_id -> message/mass/sendall -> message/mass/get`.
- Never run both submit routes for the same confirmed bundle.

## Idempotency

The mass-send payload includes a deterministic `clientmsgid` of exactly 32 ASCII bytes. Official documentation says WeChat checks duplicate `clientmsgid` values within 24 hours and returns the existing `msg_id` for error `45065`.

The controller still does not retry automatically after an ambiguous network result. A later reconciliation requires:

1. State is `unknown`.
2. The configured delay has elapsed.
3. The user reconfirms the exact bundle, mass-send action, target draft, and all-followers audience.
4. The same `clientmsgid` is reused.

`freepublish/submit` has no equivalent client-side idempotency key in the documented contract. An ambiguous publish-only result must be inspected manually and must not be resubmitted.

## Publication statuses

`freepublish/get.publish_status`:

- `0`: success
- `1`: publishing
- `2`: originality failure
- `3`: general failure
- `4`: platform audit rejected
- `5`: all articles deleted by the user after success
- `6`: all articles blocked by the platform after success

Only `0` is successful for the current operation.

`message/mass/get.msg_status`:

- `SEND_SUCCESS`: success
- `SENDING`: pending
- `SEND_FAIL`: failure
- `DELETE`: deleted

## Safety protection and capability limits

Official mass-send documentation states that accounts with API mass-send protection enabled require administrator confirmation after a send-to-all request. Administrator rejection or no confirmation within 30 minutes fails the operation.

Relevant stop or handoff codes include:

- `45028`: current publication quota exhausted
- `45062`: advertising agreement requires use of `mp.weixin.qq.com`
- `48001`: API unauthorized
- `48004`: API forbidden
- `48021`: auto-saved draft cannot be previewed or sent until manually saved
- `53504`: quiz required in the Official Account backend
- `89504`: mass-send is still in approval
- `89505`: mass-send entered administrator confirmation

Do not translate any of these into publish-only. Preserve state and either stop or use the user's current Chrome for the same already-confirmed operation.

Official publishing documentation also notes that, since July 2025, publishing API access is withdrawn from individual accounts, uncertified enterprise accounts, and accounts whose type does not support certification. Treat account eligibility as a live preflight concern.

## State model

The project state is keyed by `bundleHash`, computed from:

- Markdown bytes
- every local body image
- cover image
- theme name and color
- theme CSS bytes when configured
- title, author, and account alias

External-write confirmation is additionally scoped to:

- exact controller action
- resolved account alias
- target draft `media_id` and article index when applicable
- `all_followers` audience for mass-send

The resulting action token is not interchangeable across draft creation, draft update, draft adoption, publish-only, mass-send, or reconciliation.

Terminal or guarded states:

- Draft: `saved`, `unknown`, `consumed_by_mass_send`
- Publish: `submitting`, `publishing`, `published`, `failed`, `unknown`
- Mass: `submitting`, `sending`, `sent`, `failed`, `awaiting_admin_confirmation`, `unknown`, `reconciling`

Every submit intent is written to state and audit before the external request. This ordering is required for crash recovery.

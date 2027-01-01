# Releasing

> **Shared release pipeline (current).** `.github/workflows/release.yml` is a
> thin caller of the reusable workflow in
> [`Stijnus/dsh-plugin-workflows`](https://github.com/Stijnus/dsh-plugin-workflows).
> A `v*` tag validates the tag, installs, typechecks/builds/tests, publishes to
> npm with provenance, creates the GitHub Release with the exact npm tarball and
> SHA-256, records the publish time in `market-index.json` (this repository and
> the suite index) and purges jsDelivr. **The market-index update is automatic**
> — no manual edit or commit is needed after npm confirms the version.
> `workflow_dispatch` is a dry run; set `sync_index=true` to refresh the indexes
> for an already published version. Trusted-publishing setup and the release
> steps below remain valid unless they mention a separate `github-release.yml`
> or a manual market-index update.

Releases are tag-driven. Pushing a `vX.Y.Z` tag runs the shared release
workflow, which validates the tag against `package.json`, installs
dependencies, runs the tests and lint, skips publishing when that version
already exists on the registry, publishes with
`npm publish --provenance --access public`, waits until the registry exposes
the new version, creates the GitHub Release and updates the market indexes.

The workflow authenticates with npm **trusted publishing** (OIDC), so no
`NPM_TOKEN` secret is stored in GitHub.

## Release status

`0.3.2` was published from the `v0.3.2` tag (workflow run `49098392883`);
registry shasum `c8b1dda90ed3fd636774dd6391bce745c2937e90`, and npm reports a
SLSA provenance attestation naming `release.yml`. It is a documentation-only
release: the npm README states the `0.3.0-rc.1` minimum and the CHANGELOG records
the 0.2.x support drop. GitHub Release:
`https://github.com/Stijnus/dsh-composer-snippets/releases/tag/v0.3.2`.

`0.3.1` was published from the `v0.3.1` tag (workflow run `49097837126`);
registry shasum `ec033284d8da9b5a5180c4ef5eea2a7202061866`, and npm reports a
SLSA provenance attestation naming `release.yml`. It injects
`connection.authentication` so `ctx.connection.admit()` resolves the credential
verifier on DSH 0.3.0-rc.1, and requires Harness `>=0.3.0-rc.1 <0.4.0-0`; 0.2.x
is no longer supported. GitHub Release:
`https://github.com/Stijnus/dsh-composer-snippets/releases/tag/v0.3.1`.

`0.3.0` was published from the `v0.3.0` tag (workflow run `48976563211`);
registry shasum `16a17e56c4e580b43ea97e84fcb89a8e106b62f5`, and npm reports a
SLSA provenance attestation naming `release.yml`. The GitHub Release carries
the exact npm tarball `dsh-composer-snippets-0.3.0.tgz`. It adds the Ideas tab,
library consolidation, the page scroll fix, and ships three starter snippets.

`0.2.2` was published from the `v0.2.2` tag (workflow run `47637417527`);
registry shasum `96b8b79615b2c4dd23cb100f786aff12335b27eb`, and npm reports a
SLSA provenance attestation. It fixes snippet file ids, hand-written frontmatter
preservation, duplicated kind/order, and the atomic-save temporary name, and
adds the ESLint gate to CI.

`0.2.1` was published from the `v0.2.1` tag (workflow run `47584736391`);
registry shasum `f580e85e2d4527db5ecaa85b5360f247f6fdce7d`. It moves the
Chinese README to `docs/README.zh-CN.md` so npm serves the English `README.md`,
and the market indexes now point at `0.2.1`.

`0.2.0` was published from the `v0.2.0` tag by
`.github/workflows/release.yml` using npm trusted publishing on 2026-12-06
(workflow run `47584069133`). `latest` points at `0.2.0`; registry shasum
`d0527e1f1acb5034131709a7f19d9c9f8abb4979`, and npm reports a SLSA provenance
attestation. The GitHub release `v0.2.0` carries the exact npm tarball, and the
suite market index in `Stijnus/dsh-composer-predictions` lists this plugin at
`0.2.0`.

`0.1.3` was published from the `v0.1.3` tag by
`.github/workflows/release.yml` using npm trusted publishing on 2026-12-05
(workflow run `47521221966`). `latest` points at `0.1.3`; registry shasum
`c4d8168007aa36b0d2094705d6ff20a9f634e11e`, and npm reports a SLSA provenance
attestation.

`0.1.2` was published from the `v0.1.2` tag by
`.github/workflows/release.yml` using npm trusted publishing on 2026-12-05
(workflow run `47516258471`). `latest` points at `0.1.2`; registry shasum
`f7bb314d4a3b756e210dedebcf1b7cfb1888ad92`, and npm reports a SLSA provenance
attestation.

`0.1.1` was the first CI-published release (shasum
`03770177b5d8edb65e31f23bc2216352368cbcae`) and verified the trusted-publisher
configuration end to end (workflow run `47515724718`).

`0.1.0` was the initial local publish (shasum
`16d63bb710d17776441fed574e7d5c8e446d04d2`) and has no provenance attestation;
the `v0.1.0` release workflow verified the already-published version and skipped
republishing.

Trusted publishing is configured on npm for this package (2026-12-05):
GitHub Actions, repository `Stijnus/dsh-composer-snippets`, workflow
`release.yml`, trust id `24ef6dc2-0256-48fe-b8bf-96c5c3333f78`.

The registry also carries npm's `0.0.0-stage` stub from package creation; it is
not a release and `latest` does not point at it.

## CI actions

Both workflows use `actions/checkout@v5` and `actions/setup-node@v5`, which run
on Node 24. The test workflow installs the locked dev dependencies with
`npm ci`, then runs `npm run lint`, `npm test`, and `npm pack --dry-run`. The
`v0.1.2` release run (`47516258471`) confirmed the v5 actions in CI and showed
no Node 20 deprecation annotation.

## Trusted publishing (configured)

The package trusts GitHub Actions in `Stijnus/dsh-composer-snippets` running
`.github/workflows/release.yml` (no environment), with publish and stage-publish
permissions (npm records both). The same configuration can be inspected or
replaced with:

```sh
npm trust list dsh-composer-snippets
# or repeat the original setup command:
npm trust github dsh-composer-snippets \
  --file release.yml \
  --repository Stijnus/dsh-composer-snippets \
  --allow-publish -y
```

Both `npm trust` commands require an interactive 2FA approval. The `v0.1.1`,
`v0.1.2`, and `v0.1.3` releases published successfully through this
configuration. If the
trust is revoked, a tag for an unpublished version fails at the publish step
with an authentication error until it is recreated.

The npm web equivalent is under the package's **Settings → Trusted publishing**
with the same repository, workflow, and no environment.

## Cut a release

```sh
# 1. Land the change on main with tests green.
npm test

# 2. Bump the version and update CHANGELOG.md.
npm version patch --no-git-tag-version   # or minor / major
#    edit CHANGELOG.md: move "Unreleased" entries under the new version

# 3. Commit and tag.
git add -A
git commit -m "chore(release): v$(node -p "require('./package.json').version")"
git tag "v$(node -p "require('./package.json').version")"

# 4. Push the commit and the tag; CI publishes.
git push origin main --follow-tags
```

`npm version` is intentionally run with `--no-git-tag-version` so the version
bump is committed together with the changelog before the tag is created.

## Market index

`market-index.json` is a DSH format-1 market index listing this package so a
Discover tab can show it. The shared release workflow records the new version
and exact npm `publishTimestamp` automatically after npm confirms it, in both
this file and the suite index, and purges the jsDelivr copy. Do not edit it by
hand; recover with a manual `sync_index=true` run if the index step failed.

The raw index URL is:

```
https://raw.githubusercontent.com/Stijnus/dsh-composer-snippets/main/market-index.json
```

## Verify

```sh
npm view dsh-composer-snippets version
npm view "dsh-composer-snippets@${release_version}" dist.attestations
```

The npm page shows a **Provenance** badge linking the tarball to the workflow
run.

## Finish publication

1. Wait for the tag's release workflow and version verification to succeed.
2. The shared workflow creates the GitHub Release and attaches the verified npm
   tarball and checksum.
3. The shared workflow updates the market indexes from npm metadata; confirm the
   public raw URL through the purge.
4. Keep README installation commands unversioned and release links pointed at
   `releases/latest`.
5. Check npm `latest`, the GitHub release asset, the raw index, and main CI.

## Notes

- npm publishes asynchronously: a `202` from the registry can take minutes to
  appear in `npm view`, so a slow `latest` bump is not a failure. Do not retry
  while the previous publish is still processing.
- Fallback without trusted publishing: add an `NPM_TOKEN` repository secret
  with publish rights and give `actions/setup-node` a `registry-url`, then set
  `NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}` on the publish step. Prefer OIDC.
- The package has no runtime dependencies; only Node 24 is needed to run the
  tests and pack the tarball.

## Compatibility checks

The compatibility range starts at the tested Harness `0.3.0-rc.1`, where
`connection.admit()` resolves its verifier through the `connection.authentication`
sub-service; the Host injects both names. Earlier Hosts do not provide the
sub-service. Re-test before widening it. The client registers into the shipped
input-trigger service (`ctx.inputTriggers.registerSource`) and relies on the
conversation input machine applying `text` outcomes from menu picks and Space
adjudication. The Host uses the `webServer`, `connection`, and `commands`
services, and only accepts owner peers on `GET /snippets/catalog`. A Harness
upgrade can change these contracts even within a preview series.

Before tagging, run `npm run lint` and `npm test`, install the exact packed tarball in a fresh
profile, and check the `/` menu group, Space expansion, `/snippets`, and the
catalog endpoint's 401/403 behavior. Keep the user's drafts and snippets
untouched.

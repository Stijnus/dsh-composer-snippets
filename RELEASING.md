# Releasing

Releases are tag-driven. Pushing a `vX.Y.Z` tag runs
`.github/workflows/release.yml`, which:

1. checks that the tag matches `package.json` `version`,
2. runs the tests,
3. skips publishing when that version already exists on the registry,
4. publishes with `npm publish --provenance --access public`,
5. waits until the registry exposes the new version.

The workflow authenticates with npm **trusted publishing** (OIDC), so no
`NPM_TOKEN` secret is stored in GitHub.

## First release

The package name `dsh-composer-snippets` is not published yet. npm trusted
publishing is configured per existing package, so the very first publication is
the exception: publish `0.1.0` locally from a signed-in account with publish
rights.

```sh
# Confirm the name is still available (404).
npm view dsh-composer-snippets version

# Test and inspect what npm will receive.
npm test
npm pack --dry-run

# First publication (npm login and 2FA required).
npm publish --access public
```

After npm has the package, configure trusted publishing (next section) and
push the `v0.1.0` tag. The release workflow sees the existing version and skips
republishing, so it still verifies the registry state and earlier tag/package
consistency.

If npm later offers a pending publisher for a package that does not exist yet,
that can replace the manual first publish, but do not assume it is available.

## One-time setup: trusted publishing

npm must be told which repository and workflow may publish this package.

1. Open <https://www.npmjs.com/package/dsh-composer-snippets> → **Settings**.
2. Under **Trusted publishing**, add a **GitHub Actions** publisher:
   - Organization or user: `Stijnus`
   - Repository: `dsh-composer-snippets`
   - Workflow filename: `release.yml`
   - Environment: leave empty
   - Allowed actions: enable direct `npm publish`
3. Save. Complete the first successful publication within two days, before a
   new publisher configuration expires.

Until this exists, a tag for an unpublished version fails at the publish step
with an authentication error.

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
Discover tab can show it. After npm confirms the new version, update its
`plugins[0].versions[0]` (version and `publishTimestamp` in Unix seconds):

```sh
npm view dsh-composer-snippets time --json   # exact publish time
```

Commit and push the index update only after the published version is visible.
The raw index URL is:

```
https://raw.githubusercontent.com/Stijnus/dsh-composer-snippets/main/market-index.json
```

The suite index in `Stijnus/dsh-composer-predictions` only lists published
plugins; add this plugin there after its first npm release.

## Verify

```sh
npm view dsh-composer-snippets version
npm view "dsh-composer-snippets@${release_version}" dist.attestations
```

The npm page shows a **Provenance** badge linking the tarball to the workflow
run.

## Finish publication

1. Wait for the tag's release workflow and version verification to succeed.
2. Download the exact public npm tarball, verify its registry integrity and
   files against the tag, and attach it to a GitHub release for that tag.
3. Update the market index version, actual publish timestamp, and `engines`
   from npm metadata; confirm the public raw URL.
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

The compatibility range starts at the tested Harness `0.2.1-rc.3` and excludes
`0.3.0`. Re-test before widening it. The client registers into the shipped
input-trigger service (`ctx.inputTriggers.registerSource`) and relies on the
conversation input machine applying `text` outcomes from menu picks and Space
adjudication. The Host uses the `webServer`, `connection`, and `commands`
services, and only accepts owner peers on `GET /snippets/catalog`. A Harness
upgrade can change these contracts even within a preview series.

Before tagging, run `npm test`, install the exact packed tarball in a fresh
profile, and check the `/` menu group, Space expansion, `/snippets`, and the
catalog endpoint's 401/403 behavior. Keep the user's drafts and snippets
untouched.

# Releasing

WeekPane is distributed as a plugin ZIP. Wensu can install it from the plugin page ("从 ZIP 安装") or by extracting it into the plugin directory; there is no remote marketplace or URL installer yet.

## Repository

| Field | Value |
| --- | --- |
| Repository | `bomu1121/weekpane` |
| Default branch | `main` |
| One plugin per repository | Yes |
| License | MIT |
| Release asset | `weekpane.workbench-<version>.zip` + `.sha256` + `registry.json` |

## Update registry

`plugin/plugin.json` declares a stable HTTPS registry URL:

```text
https://github.com/bomu1121/weekpane/releases/latest/download/registry.json
```

`npm run package` computes SHA256 from the actual ZIP and writes `dist/registry.json` with `id`, `version`, `zip`, `sha256` and `minAppVersion`. Wensu reads this file from the plugin page ("检查更新") and only shows the version difference; it does not download or install automatically. When the selected ZIP has a sibling `.sha256`, Wensu verifies it before replacing the current plugin.

Publish the ZIP, `.sha256` and `registry.json` together. If an older release has no registry asset, the stable latest URL returns 404 until a new release is published or the asset is uploaded manually.

## Versioning

`package.json` and `plugin/plugin.json` must carry the same `x.y.z` version. A release tag is `v<version>`, for example `v0.2.0`. `tools/package.mjs` rejects a tag that does not match.

## Release steps

```powershell
cd D:\Develop\weekpane
npm ci
npm run verify
npm run package

git add .
git commit -m "release: v0.2.0"
git tag v0.2.0
git push origin main --tags
```

Pushing the tag runs `.github/workflows/release.yml`, which verifies, packages and attaches:

- `weekpane.workbench-<version>.zip`
- `weekpane.workbench-<version>.zip.sha256`
- `registry.json` (host update-check metadata)

## Package layout

The ZIP has one top-level directory named exactly like the plugin id:

```text
weekpane.workbench/
├─ plugin.json
├─ main.js
└─ site/
   ├─ index.html
   ├─ icon.svg
   └─ assets/...
```

Users either pick the ZIP in Wensu's plugin page or extract it into:

```text
%APPDATA%\com.yebian.notes\plugins\
```

Replacing the plugin directory keeps `state.json` one level above it, so enabled state and permissions survive an upgrade. The host validates the manifest, capability ids and `minAppVersion` before replacing an existing installation.

## Compatibility notes

Each release should state the Wensu commit/tag used for host integration verification. A UI-only change may not require a new host build, but a new RPC method, capability, permission or protocol message does.

## Not supported yet

- No marketplace, download counts or signatures.
- No direct install from a URL; download the ZIP first.
- Update checks are read-only: no automatic ZIP download or install.

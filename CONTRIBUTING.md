# React binding checks

Use Node 22 or 24 and npm. The main lock tests the native AgentFootprint 21.9.0
subscription API. An isolated fixture checks the AgentFootprint 1.10.0 callback
contract with its original peer. Neither test requires a model key.

```sh
npm ci --ignore-scripts --strict-peer-deps
npm ci --prefix test/consumer --ignore-scripts --strict-peer-deps
npm run typecheck
npm test
npm run build
npm run check:package
```

The package check verifies the archive file list, both module formats, the
README quick start and legacy type compatibility. CI compares the tarballs from
the two Node versions byte for byte.

## Stable release

1. Prepare matching versions in the manifest, lock and changelog. Open a PR,
   obtain independent review, and wait for the checks before merging.
2. Confirm the npm trusted publisher for `agentfootprint-frontend` names
   `footprintjs/agentfootprint-frontend`, workflow `npm-release.yml` and
   environment `npm`. Confirm GitHub allows release tags in this environment.
3. Publish a regular GitHub release tagged `v<version>` at the reviewed main
   commit. Wait for the React package workflow to verify the published
   archive. Only its publish job receives OIDC permissions.
4. On failure, check the public registry and the workflow log before retrying
   the same release run. The workflow checks existing bytes for an already
   published version. A changed archive requires a fresh version and review.

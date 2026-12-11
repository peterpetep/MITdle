#!/usr/bin/env bash
# Builds the image for Hyades (amd64), pushes it to Forgejo, and tells Hyades
# to pull it. Usage: npm run deploy. Same flow as castlefall; see DEPLOY.md.
#
# Settings come from the environment or the gitignored .env.hyades file:
#   HYADES_UPDATE_TOKEN  from `updtoken` in the Hyades console (optional;
#                        without it, run `update` on Hyades yourself)
#   MITDLE_IMAGE         defaults to forgejo.mit.edu/peterxyd/mitdle:latest
#   CONTAINER_CLI        podman (default) or docker
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ -f .env.hyades ]]; then
  set -a
  source .env.hyades
  set +a
fi

image="${MITDLE_IMAGE:-forgejo.mit.edu/peterxyd/mitdle:latest}"
cli="${CONTAINER_CLI:-podman}"

# Hyades runs x86 machines; a plain build on an Apple Silicon Mac makes an
# arm64 image that dies with "Exec format error".
echo "Building ${image} for linux/amd64..."
"$cli" build --platform linux/amd64 -t "${image}" .

echo "Pushing ${image}..."
"$cli" push "${image}"

if [[ -n "${HYADES_UPDATE_TOKEN:-}" ]]; then
  echo "Asking Hyades to update..."
  curl -sS --fail-with-body -X POST -H "X-Token: $HYADES_UPDATE_TOKEN" https://hyades.mit.edu
  echo
  echo "Done. Check with \`logs mitdle\` in the Hyades console."
else
  echo "Pushed. No HYADES_UPDATE_TOKEN set, so run \`update\` in the Hyades console."
fi

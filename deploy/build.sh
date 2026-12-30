#!/bin/sh
# Builds deploy/app.tgz: a small ready-to-run server package for a low-memory server.
# Run from the repository root after `npm ci`.
set -e
npm run build
W=$(mktemp -d)
chmod 755 "$W" # tar keeps this mode, and the service user must be able to enter the folder
npx esbuild server.ts --bundle --platform=node --target=node20 --format=cjs \
  --external:next --external:socket.io --outfile="$W/server.js"
cp -r .next "$W/"
rm -rf "$W/.next/cache" "$W/.next/dev" "$W/.next/trace" "$W/.next/trace-build" "$W/.next/types" "$W/.next/diagnostics"
echo 'module.exports = {};' > "$W/next.config.js"
node -e '
const v = (p) => require(process.cwd() + "/node_modules/" + p + "/package.json").version;
const deps = Object.fromEntries(["next", "react", "react-dom", "socket.io"].map((p) => [p, v(p)]));
require("fs").writeFileSync(process.argv[1] + "/package.json", JSON.stringify({ name: "jurgun-server", private: true, dependencies: deps }, null, 2));
' "$W"
(cd "$W" && npm install --package-lock-only --omit=optional --no-audit --no-fund)
tar czf deploy/app.tgz -C "$W" .
rm -rf "$W"

// Untracked helper: print every route (method, path, guards) from the
// source route files, combined with the mount prefixes in app.ts.
const fs = require("fs");
const path = require("path");

const src = path.join(__dirname, "src");
const appTs = fs.readFileSync(path.join(src, "app.ts"), "utf8");
const mounts = {};
for (const m of appTs.matchAll(/app\.use\("([^"]+)",\s*(\w+)\)/g)) {
  mounts[m[2]] = m[1];
}

const modDir = path.join(src, "modules");
for (const mod of fs.readdirSync(modDir)) {
  const routeFile = path.join(modDir, mod, `${mod}.route.ts`);
  if (!fs.existsSync(routeFile)) continue;
  const text = fs.readFileSync(routeFile, "utf8");
  const routerName = (text.match(/export const (\w+) = Router\(\)/) || [])[1];
  const prefix = mounts[routerName] || `??${routerName}`;
  const re = /(\w+)\.(get|post|patch|put|delete)\(\s*(?:"([^"]*)")?([\s\S]*?)catchAsync\(/g;
  let m;
  const rows = [];
  while ((m = re.exec(text))) {
    const middlewares = m[4]
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s && !s.startsWith("//"))
      .map((s) => (s.match(/^(verifyToken|optionalToken|requireRole\("[^"]*"\)|requireApprovedSeller|validateBody\(\w+\)|chatLimiter|parseId\(\w+\))/) || [])[0])
      .filter(Boolean);
    rows.push(`  ${m[2].toUpperCase().padEnd(6)} ${prefix}${m[3] || "/"}  [${middlewares.join(", ") || "-"}]`);
  }
  if (rows.length) {
    console.log(`\n${prefix} (${mod})`);
    rows.forEach((r) => console.log(r));
  }
}

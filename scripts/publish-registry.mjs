#!/usr/bin/env node
// Keeps the Official MCP Registry entry of Kickinpon in step with the site (Kick-inPon INC-52, PB-59).
// The site's own /.well-known/mcp/server.json is what gets published, byte for byte; this script only decides
// whether a publish is due. It never reads a key: signing in and publishing are separate workflow steps.
//
//   node scripts/publish-registry.mjs --plan --out <folder>   write <folder>/server.json when a publish is due
//   node scripts/publish-registry.mjs --check                 exit 1 unless the Registry's latest equals the site's
//
// --site <url or file>       the server.json to publish (default https://kickinpon.com/.well-known/mcp/server.json)
// --registry <url or file>   the Registry's answer for the name (default: the Official MCP Registry's search)
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const serverName = "com.kickinpon/kickinpon";
export const defaultSite = "https://kickinpon.com/.well-known/mcp/server.json";
export const defaultRegistry = `https://registry.modelcontextprotocol.io/v0/servers?search=${encodeURIComponent(serverName)}`;

async function read(source) {
  if (!/^https?:\/\//.test(source)) return readFileSync(source);
  const res = await fetch(source, { headers: { "user-agent": "kickinpon-sync/1.0", accept: "application/json" } });
  if (!res.ok) throw new Error(`GET ${source} returned ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** The Registry's latest entry for the name, or null when it has none. */
export function latestOf(registryAnswer) {
  const mine = (registryAnswer.servers ?? []).filter((s) => s.server?.name === serverName);
  const latest = mine.find((s) => s._meta?.["io.modelcontextprotocol.registry/official"]?.isLatest === true);
  return latest ? latest.server : null;
}

/** What to do: publish when the site's version is not the Registry's latest version. */
export function decide(siteBytes, registryAnswer) {
  const site = JSON.parse(siteBytes.toString("utf8"));
  if (site.name !== serverName) throw new Error(`the site's server.json is named ${site.name}, expected ${serverName}`);
  if (typeof site.version !== "string" || typeof site.description !== "string") throw new Error("the site's server.json lacks version or description");
  const latest = latestOf(registryAnswer);
  const publish = latest === null || latest.version !== site.version;
  const inStep = latest !== null && latest.version === site.version && latest.description === site.description;
  return { publish, inStep, site: { version: site.version, description: site.description }, latest: latest ? { version: latest.version, description: latest.description } : null };
}

async function main() {
  const args = process.argv.slice(2);
  const valueOf = (flag, fallback) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : fallback);
  const siteBytes = await read(valueOf("--site", defaultSite));
  const verdict = decide(siteBytes, JSON.parse((await read(valueOf("--registry", defaultRegistry))).toString("utf8")));
  console.log(`site: ${verdict.site.version}  registry latest: ${verdict.latest ? verdict.latest.version : "none"}`);
  if (args.includes("--check")) {
    if (verdict.inStep) console.log("ok   the Registry's latest version and description equal the site's server.json");
    else {
      console.error("FAIL the Registry's latest entry differs from the site's server.json");
      process.exitCode = 1;
    }
    return;
  }
  if (!args.includes("--plan")) throw new Error("give --plan --out <folder> or --check");
  const out = valueOf("--out", undefined);
  if (!out) throw new Error("--plan needs --out <folder>");
  if (verdict.publish) {
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, "server.json"), siteBytes); // the site's bytes, unchanged
    console.log(`publish due: ${out}/server.json written`);
  } else if (!verdict.inStep) {
    throw new Error(`the description changed on the site but the version is still ${verdict.site.version}: the Registry does not accept that. Raise the version in Kick-inPon.`);
  } else console.log("nothing to publish");
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `publish=${verdict.publish}\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error(`publish-registry: ${error.message}`);
    process.exitCode = 1;
  });
}

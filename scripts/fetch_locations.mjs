#!/usr/bin/env node

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const BASE_URL = "https://returnright.sg";
const API_BASE = `${BASE_URL}/px-api`;
const locationsUrl = (suffix = "") => `${API_BASE}/locations${suffix}`;

// The API gateway has blocked non-browser user-agents with 403 before.
// Try a normal desktop browser UA first, then fall back to other common ones.
const USER_AGENTS = [
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
];

function baseHeaders(userAgent, extra = {}) {
  return {
    "user-agent": userAgent,
    accept: "application/json, text/plain, */*",
    "x-bcrs-client": "web",
    referer: `${BASE_URL}/px/`,
    origin: BASE_URL,
    ...extra,
  };
}

// Once a user-agent works, keep using it for the rest of the run so the
// token request and locations request stay consistent.
let preferredUaIndex = 0;

// Fetch with user-agent fallback when the gateway rejects a UA (403).
async function fetchWithUaFallback(url, context, extraHeaders = {}) {
  let lastError;
  for (let i = preferredUaIndex; i < USER_AGENTS.length; i++) {
    const ua = USER_AGENTS[i];
    let response;
    try {
      response = await fetch(url, { headers: baseHeaders(ua, extraHeaders) });
    } catch (error) {
      lastError = error;
      console.error(`${context} attempt ${i + 1}/${USER_AGENTS.length} network error (${error.message}), trying next user-agent...`);
      continue;
    }
    if (response.status === 403 && i < USER_AGENTS.length - 1) {
      console.error(
        `${context} attempt ${i + 1}/${USER_AGENTS.length} blocked (HTTP 403), trying next user-agent...`,
      );
      continue;
    }
    if (!response.ok) {
      await throwHttp(url, context, response);
    }
    preferredUaIndex = i;
    return response;
  }
  throw new Error(`${context} failed after trying ${USER_AGENTS.length - preferredUaIndex} user-agent(s): ${lastError?.message ?? "unknown error"}`);
}

async function throwHttp(url, context, response) {
  const server = response.headers.get("server") ?? "?";
  const contentType = response.headers.get("content-type") ?? "?";
  const body = (await response.text()).slice(0, 500);
  throw new Error(
    `${context} failed: ${url} -> HTTP ${response.status} ${response.statusText} (server=${server}, content-type=${contentType}) body=${body}`,
  );
}

async function readJson(url, context, response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    const server = response.headers.get("server") ?? "?";
    throw new Error(
      `${context} returned non-JSON: ${url} -> HTTP ${response.status} (server=${server}) body=${text.slice(0, 500)}`,
    );
  }
}

async function fetchMapToken() {
  const url = locationsUrl("/access-token");
  const response = await fetchWithUaFallback(url, "token request");
  const body = await readJson(url, "token request", response);
  const token = body?.data?.token;
  if (!token) {
    throw new Error(`Token response missing data.token: ${JSON.stringify(body).slice(0, 200)}`);
  }
  return token;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");
const SNAPSHOT_PATH = path.join(DATA_DIR, "latest.json");

function hasFiniteCoord(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === "string" && value.trim() === "") return false;
  return Number.isFinite(Number(value));
}

// Records with neither a name nor coordinates are unprovisioned backend
// entries (no site metadata, unmappable) — pure noise, drop them.
function isUsableLocation(item) {
  const hasName =
    typeof item?.locationName === "string" && item.locationName.trim() !== "";
  return hasName || (hasFiniteCoord(item?.latitude) && hasFiniteCoord(item?.longitude));
}

async function fetchLocations(token) {
  const url = locationsUrl();
  const response = await fetchWithUaFallback(url, "locations request", {
    "x-bcrs-map-token": token,
  });
  const body = await readJson(url, "locations request", response);
  if (!Array.isArray(body?.data)) {
    throw new Error(`Unexpected body for ${url}: ${JSON.stringify(body).slice(0, 200)}`);
  }
  return body.data;
}

// One token refresh + retry, for expired/single-use tokens.
async function fetchLocationsResilient() {
  let token = await fetchMapToken();
  try {
    return await fetchLocations(token);
  } catch (error) {
    console.error(`Locations attempt 1 failed (${error.message}), refreshing token and retrying...`);
    token = await fetchMapToken();
    return await fetchLocations(token);
  }
}

async function main() {
  await mkdir(DATA_DIR, { recursive: true });
  const full = await fetchLocationsResilient();
  const data = full.filter(isUsableLocation).sort((a, b) => a.id - b.id);
  await writeFile(SNAPSHOT_PATH, `${JSON.stringify({ status: "ok", data }, null, 2)}\n`);

  console.log(
    JSON.stringify({
      snapshot: path.relative(ROOT, SNAPSHOT_PATH),
      full_total: full.length,
      filtered_out: full.length - data.length,
      total_locations: data.length,
    }),
  );
}

main().catch((error) => {
  console.error(`[${new Date().toISOString()}] Failed to fetch API: ${error.stack ?? error.message}`);
  process.exit(1);
});

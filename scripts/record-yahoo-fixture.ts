/**
 * Record all Yahoo API payloads for one league into fixtures/yahoo/<leagueKey>/.
 *
 * Runs Yahoo's out-of-band OAuth flow itself, so the access token lives only inside this
 * process — it is never printed or written to disk. Needs YAHOO_CLIENT_ID and
 * YAHOO_CLIENT_SECRET in the environment (e.g. `--env-file=.env.local`).
 *
 * Usage: pnpm tsx --env-file=.env.local scripts/record-yahoo-fixture.ts [leagueKey]
 * Without a leagueKey it lists your leagues and asks which one to record.
 *
 * Team keys and weeks are read straight from the raw league JSON (not through the
 * adapter's normalization), so recording still works when the adapter is what's broken.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { createHttpYahooApi } from "@/providers/yahoo/client";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

async function getAccessToken(ask: (q: string) => Promise<string>): Promise<string> {
  const clientId = requireEnv("YAHOO_CLIENT_ID");
  const clientSecret = requireEnv("YAHOO_CLIENT_SECRET");
  const authUrl = new URL("https://api.login.yahoo.com/oauth2/request_auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", "oob");
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "fspt-r");
  console.log(`\nOpen this URL, approve access, and copy the code Yahoo shows:\n\n${authUrl}\n`);
  const code = (await ask("Code: ")).trim();

  const res = await fetch("https://api.login.yahoo.com/oauth2/get_token", {
    method: "POST",
    headers: {
      authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ grant_type: "authorization_code", redirect_uri: "oob", code }),
  });
  if (!res.ok) throw new Error(`Token exchange failed: ${res.status} ${await res.text()}`);
  const data = (await res.json()) as { access_token?: unknown };
  if (typeof data.access_token !== "string") throw new Error("No access_token in response");
  return data.access_token;
}

function uniqueMatches(json: unknown, pattern: RegExp): string[] {
  return [...new Set([...JSON.stringify(json).matchAll(pattern)].map((m) => m[1]))];
}

async function main(): Promise<void> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q: string) => rl.question(q);
  const api = createHttpYahooApi(await getAccessToken(ask));

  let leagueKey = process.argv[2];
  if (!leagueKey) {
    const leagues = await api.getUserLeagues();
    const keys = uniqueMatches(leagues, /"league_key":"([^"]+)"/g);
    const names = uniqueMatches(leagues, /"name":"([^"]+)"/g);
    console.log("\nLeague keys found:", keys.join(", "));
    console.log("League names found:", names.join(" | "));
    leagueKey = (await ask("League key to record: ")).trim();
  }
  rl.close();

  const dir = path.join("fixtures", "yahoo", leagueKey);
  await fs.mkdir(dir, { recursive: true });
  const write = (name: string, data: unknown) =>
    fs.writeFile(path.join(dir, `${name}.json`), JSON.stringify(data));

  console.log(`Fetching league ${leagueKey}...`);
  const league = await api.getLeague(leagueKey);
  await write("league", league);

  const teamKeys = uniqueMatches(league, /"team_key":"([^"]+)"/g);
  const [endWeek] = uniqueMatches(league, /"end_week":"?(\d+)"?/g);
  const weeks = Array.from({ length: Number(endWeek ?? 17) }, (_, i) => i + 1);
  console.log(`${teamKeys.length} teams, weeks 1-${weeks.length}`);

  await write("transactions", await api.getTransactions(leagueKey));
  await write("draftresults", await api.getDraftResults(leagueKey));
  for (const week of weeks) {
    await write(`scoreboard-${week}`, await api.getScoreboard(leagueKey, week));
    await Promise.all(
      teamKeys.map(async (teamKey) =>
        write(`roster-${teamKey}-${week}`, await api.getRoster(teamKey, week)),
      ),
    );
    console.log(`  week ${week} done`);
  }

  console.log(`Recorded to ${dir}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

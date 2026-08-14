import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function readRepoFile(relativePath) {
  return readFile(new URL(`../${relativePath}`, import.meta.url), "utf8");
}

test("Codex for OSS narrative answers stay within the official 500-character limit", async () => {
  const application = await readRepoFile("docs/CODEX_FOR_OSS_APPLICATION.md");
  const answers = application
    .split("\n")
    .filter((line) => line.startsWith("> "))
    .map((line) => line.slice(2));

  assert.equal(answers.length, 3);
  for (const answer of answers) {
    assert.ok(answer.length <= 500, `application answer is ${answer.length} characters`);
  }

  const statedLengths = [...application.matchAll(/— (\d+)\/500 characters/g)].map((match) =>
    Number(match[1]),
  );
  assert.deepEqual(statedLengths, answers.map((answer) => answer.length));
});

test("public beta guidance preserves the voluntary, privacy-safe evidence boundary", async () => {
  const guide = await readRepoFile("docs/BETA_TESTING.md");

  assert.match(guide, /five genuine invitations have been delivered/);
  assert.match(guide, /no invitation, participant, completion, or result is counted/i);
  assert.match(guide, /adds no analytics, telemetry, fingerprinting, session replay/i);
  assert.match(guide, /public_beta_feedback\.yml/);
  assert.match(guide, /mellow-cup-v1&walkthrough=1/);
});

test("maintainer case study links the required public evidence without adoption claims", async () => {
  const caseStudy = await readRepoFile("docs/MAINTAINER_CASE_STUDY.md");

  for (const requiredText of [
    "Outcome bias",
    "Immutable Decision Snapshots",
    "Blind Review",
    "Local-first privacy",
    "DOMAIN_MODEL.md",
    "THREAT_MODEL.md",
    "TEST_PLAN.md",
    "OSS_RELEASE_EVIDENCE.md",
    "thinkback-eight.vercel.app",
  ]) {
    assert.match(caseStudy, new RegExp(requiredText, "i"));
  }

  assert.match(caseStudy, /0 GitHub stars and 0 forks/);
  assert.match(caseStudy, /makes no adoption, download, performance, or security-certification claim/);
});

import { strict as assert } from "node:assert";
import { test } from "node:test";
import { acquirePostgresClient } from "./_db.ts";

test("retries session pool saturation during connection acquisition", async () => {
  let attempts = 0;
  const client = {};
  const result = await acquirePostgresClient(async () => {
    if (++attempts === 1) throw new Error("(EMAXCONNSESSION) max clients reached in session mode");
    return client;
  });
  assert.equal(result, client);
  assert.equal(attempts, 2);
});

test("does not retry unrelated errors or exhausted retry budgets", async () => {
  for (const error of [new Error("authentication failed"), new Error("EMAXCONNSESSION")]) {
    let attempts = 0;
    await assert.rejects(acquirePostgresClient(async () => { attempts++; throw error; }, 0), error);
    assert.equal(attempts, 1);
  }
});

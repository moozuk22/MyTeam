import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";

// Isolated in-memory PostgreSQL; never connects to development or production.
const db = new PGlite({ extensions: { pgcrypto } });
try {
  await db.exec(`CREATE TABLE _prisma_migrations (id VARCHAR(36) PRIMARY KEY, checksum VARCHAR(64) NOT NULL, finished_at TIMESTAMPTZ, migration_name VARCHAR(255) NOT NULL, logs TEXT, rolled_back_at TIMESTAMPTZ, started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), applied_steps_count INTEGER NOT NULL DEFAULT 0)`);
  for (const migration of readdirSync("prisma/migrations").sort()) {
    if (migration === "migration_lock.toml") continue;
    await db.exec(readFileSync(`prisma/migrations/${migration}/migration.sql`, "utf8"));
    await db.query(`INSERT INTO _prisma_migrations (id, checksum, finished_at, migration_name, applied_steps_count) VALUES (gen_random_uuid(), 'test', NOW(), $1, 1)`, [migration]);
  }
  await db.exec(`INSERT INTO partner_discounts (id, name, terms, updated_at) VALUES ('10000000-0000-4000-8000-000000000001', 'Partner', '{}', NOW())`);
  const row = (await db.query(`SELECT phone_number, call_button_text, store_button_text FROM partner_discounts`)).rows[0];
  assert.deepEqual(row, { phone_number: null, call_button_text: null, store_button_text: null });
  await db.exec(`UPDATE partner_discounts SET phone_number = '+359888123456', call_button_text = 'Call', store_button_text = 'Shop'`);
  assert.equal((await db.query(`SELECT phone_number FROM partner_discounts`)).rows[0].phone_number, "+359888123456");
  console.log("Full migration history and partner contact persistence passed on empty PostgreSQL.");
} finally { await db.close(); }

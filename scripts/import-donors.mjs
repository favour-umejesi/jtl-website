// Re-runnable import of the donor list into `subscribers`.
//
// Adds anyone not already subscribed (matched by email, case-insensitive) and
// labels everyone on the list with the "donor" group, so newsletters and
// custom emails can be sent to Donors only. Existing subscribers keep their
// name and source. A subscriber in the Trash is left there (they
// unsubscribed). Inserting via SQL skips the website welcome email.
// Labels can be changed afterwards on each subscriber's page in the admin.
//
// Run:
//   node --env-file=.env scripts/import-donors.mjs [path/to/donors.json]

import { readFile } from "node:fs/promises";
import pg from "pg";

const { DATABASE_URI } = process.env;
if (!DATABASE_URI) {
  console.error("Missing DATABASE_URI in .env");
  process.exit(1);
}

// The list lives outside git (scripts/data/ is git-ignored): names and
// emails are personal data. Format: [{ "name": "...", "email": "..." }]
const file = process.argv[2] ?? new URL("./data/donors.json", import.meta.url);
const DONORS = JSON.parse(await readFile(file, "utf8")).map((d) => [d.name, d.email]);
const GROUP = "donor";

const pool = new pg.Pool({ connectionString: DATABASE_URI, max: 1 });
const db = await pool.connect();
const counts = { added: 0, existing: 0, labelled: 0, trashed: 0 };
try {
  await db.query("begin");
  for (const [name, rawEmail] of DONORS) {
    const email = rawEmail.trim().toLowerCase();
    const found = await db.query(
      "select id, deleted_at from subscribers where lower(email) = $1",
      [email],
    );
    let id = found.rows[0]?.id;
    if (id == null) {
      const ins = await db.query(
        `insert into subscribers (name, email, source, updated_at, created_at)
         values ($1, $2, 'contact', now(), now()) returning id`,
        [name, email],
      );
      id = ins.rows[0].id;
      counts.added++;
      console.log(`ADD   ${name} <${email}>`);
    } else {
      counts.existing++;
      if (found.rows[0].deleted_at) {
        counts.trashed++;
        console.log(`TRASH ${email} is in the Trash (unsubscribed), left as is`);
        continue;
      }
      console.log(`SKIP  ${email} (already subscribed)`);
    }
    const lab = await db.query(
      `insert into subscribers_groups ("order", parent_id, value)
       select coalesce(max("order"), 0) + 1, $1, $2
       from subscribers_groups where parent_id = $1
       having not bool_or(value = $2) or count(*) = 0
       returning id`,
      [id, GROUP],
    );
    if (lab.rowCount) counts.labelled++;
  }
  await db.query("commit");
} catch (err) {
  await db.query("rollback");
  throw err;
} finally {
  db.release();
  await pool.end();
}
console.log(
  `\n${counts.added} added, ${counts.existing} already subscribed` +
    (counts.trashed ? ` (${counts.trashed} in Trash, skipped)` : "") +
    `, ${counts.labelled} newly labelled "${GROUP}".`,
);

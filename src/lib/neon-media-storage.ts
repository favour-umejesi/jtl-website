import type { PostgresAdapterArgs } from "@payloadcms/db-postgres";
import {
  customType,
  integer,
  pgTable,
  text,
  timestamp,
} from "@payloadcms/db-postgres/drizzle/pg-core";
import type { Adapter } from "@payloadcms/plugin-cloud-storage/types";
import type { Payload } from "payload";

// Media storage backed by the existing Neon database: file bytes go into the
// media_blobs table, keyed by the (Payload-deduplicated) filename. This lets
// non-technical staff upload images from the deployed admin — Vercel's
// filesystem is read-only, so the old git-tracked public/media flow required a
// local dev session, a commit, and a deploy for every image. Files uploaded
// before this change still live in public/media and are served statically;
// the static handler redirects any filename it can't find in the table.

// Keep in sync with the /api/media/file/* entry in next.config.ts headers().
// s-maxage makes Vercel's CDN cache the function response, so repeat image
// loads don't invoke the function or touch the database. Not immutable:
// replacing a file on an existing media doc can reuse its filename.
const MEDIA_CACHE_CONTROL =
  "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800";

const bytea = customType<{ data: Buffer }>({
  dataType: () => "bytea",
});

const mediaBlobs = pgTable("media_blobs", {
  filename: text("filename").primaryKey(),
  mimeType: text("mime_type").notNull(),
  filesize: integer("filesize").notNull(),
  data: bytea("data").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

type PostgresSchemaHook = NonNullable<PostgresAdapterArgs["afterSchemaInit"]>[number];

// Registers media_blobs with drizzle so dev schema pushes create the table —
// and, just as important, don't drop it as unknown.
export const registerMediaBlobsTable: PostgresSchemaHook = ({ schema }) => ({
  ...schema,
  tables: { ...schema.tables, media_blobs: mediaBlobs },
});

// The postgres adapter's node-postgres pool, absent from payload.db's public
// type. Raw parameterized queries because drizzle's query builder isn't wired
// to tables added via afterSchemaInit.
type QueryClient = {
  query: (sql: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
};

const db = (payload: Payload): QueryClient =>
  (payload.db as unknown as { pool: QueryClient }).pool;

// Media files are keyed by bare filename (as they always have been); other
// upload collections (e.g. reports) are keyed "<slug>/<filename>", since
// Payload only keeps filenames unique within one collection. Their static
// fallback is public/<slug>/, e.g. public/reports/.
/**
 * Collections whose files are only for signed-in admins (see EmailFiles.ts).
 * Their responses must never be cached publicly: the CDN would then hand a
 * file to anyone with its link, skipping the access check.
 */
const PRIVATE_COLLECTIONS = new Set(["email-files"]);
const PRIVATE_CACHE_CONTROL = "private, no-store";

export const neonMediaAdapter: Adapter = ({ collection }) => {
  const slug = collection.slug;
  const cacheControl = PRIVATE_COLLECTIONS.has(slug) ? PRIVATE_CACHE_CONTROL : MEDIA_CACHE_CONTROL;
  const key = (filename: string) => (slug === "media" ? filename : `${slug}/${filename}`);
  return {
  name: "neon-postgres",

  handleUpload: async ({ file, req }) => {
    // file.filesize can be undefined on local-API uploads; the buffer is
    // authoritative either way.
    await db(req.payload).query(
      `insert into media_blobs (filename, mime_type, filesize, data, updated_at)
       values ($1, $2, $3, $4, now())
       on conflict (filename) do update
         set mime_type = excluded.mime_type,
             filesize = excluded.filesize,
             data = excluded.data,
             updated_at = now()`,
      [key(file.filename), file.mimeType, file.buffer.byteLength, file.buffer],
    );
  },

  handleDelete: async ({ filename, req }) => {
    await db(req.payload).query("delete from media_blobs where filename = $1", [
      key(filename),
    ]);
  },

  staticHandler: async (req, { params: { filename } }) => {
    const { rows } = await db(req.payload).query(
      "select mime_type, data from media_blobs where filename = $1",
      [key(filename)],
    );

    if (rows.length > 0) {
      const row = rows[0] as { data: Buffer; mime_type: string };
      const bytes = new Uint8Array(row.data);
      // Stream in chunks rather than returning the buffer whole: Vercel caps
      // buffered function responses at ~4.5MB, but streamed responses are
      // exempt, so files up to the 10MB upload cap stay servable.
      const chunkSize = 64 * 1024;
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          for (let i = 0; i < bytes.byteLength; i += chunkSize) {
            controller.enqueue(bytes.subarray(i, i + chunkSize));
          }
          controller.close();
        },
      });
      return new Response(body, {
        headers: {
          "Cache-Control": cacheControl,
          "Content-Length": String(bytes.byteLength),
          "Content-Type": row.mime_type,
        },
      });
    }

    // Local dev only: serve git-tracked public/<slug> files directly. The dev
    // server's image optimizer (next/image) doesn't follow the redirect below,
    // so legacy pictures showed as broken locally. Vercel's optimizer does
    // follow it, and this branch is stripped from production builds.
    if (process.env.NODE_ENV === "development") {
      const local = await readPublicFile(slug, filename);
      if (local) {
        return new Response(new Uint8Array(local.bytes), {
          headers: {
            "Cache-Control": "no-store",
            "Content-Length": String(local.bytes.byteLength),
            "Content-Type": local.type,
          },
        });
      }
    }

    // File in git-tracked public/<slug> (e.g. public/media): hand off to the static/CDN
    // layer. 307 (not 308) so browsers honor the TTL instead of caching the
    // redirect forever.
    if (PRIVATE_COLLECTIONS.has(slug)) {
      return new Response("Not found", { status: 404, headers: { "Cache-Control": PRIVATE_CACHE_CONTROL } });
    }
    return new Response(null, {
      status: 307,
      headers: {
        "Cache-Control": MEDIA_CACHE_CONTROL,
        Location: `/${slug}/${encodeURIComponent(filename)}`,
      },
    });
  },
  };
};

const MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
  avif: "image/avif",
  pdf: "application/pdf",
};

/** Dev-only helper: read public/<slug>/<filename> if it exists. */
async function readPublicFile(
  slug: string,
  filename: string,
): Promise<{ bytes: Buffer; type: string } | null> {
  const { readFile } = await import("node:fs/promises");
  const path = await import("node:path");
  const dir = path.join(/* turbopackIgnore: true */ process.cwd(), "public", slug);
  const file = path.resolve(dir, filename);
  if (!file.startsWith(dir + path.sep)) return null; // no ../ escapes
  try {
    const bytes = await readFile(file);
    const ext = filename.split(".").pop()?.toLowerCase() ?? "";
    return { bytes, type: MIME[ext] ?? "application/octet-stream" };
  } catch {
    return null;
  }
}

/**
 * A stored upload's bytes, read straight from media_blobs (server-side, no
 * access check: callers decide who gets them). Null if the file isn't in the
 * table, e.g. one that lives in public/<slug>.
 */
export async function readStoredFile(
  payload: Payload,
  slug: string,
  filename: string,
): Promise<{ bytes: Buffer; mimeType: string } | null> {
  const { rows } = await db(payload).query(
    "select mime_type, data from media_blobs where filename = $1",
    [slug === "media" ? filename : `${slug}/${filename}`],
  );
  if (!rows.length) return null;
  const row = rows[0] as { data: Buffer; mime_type: string };
  return { bytes: Buffer.from(row.data), mimeType: row.mime_type };
}

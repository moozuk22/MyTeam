import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export const documentFacets = ["period", "gameMoment", "microcycle", "group"] as const;
export type DocumentFacet = typeof documentFacets[number];
export type DocumentFacets = Record<DocumentFacet, { value: string; label: string }[]>;

export function readDocumentListFilters(query: URLSearchParams) {
  const sort = query.get("sort");
  if (sort !== "date" && sort !== "date-asc") return null;

  return {
    sort,
    period: (query.get("period") ?? "").trim().slice(0, 100),
    gameMoment: (query.get("gameMoment") ?? "").trim().slice(0, 160),
    microcycle: (query.get("microcycle") ?? "").trim().slice(0, 40),
    group: (query.get("group") ?? "").trim().slice(0, 100),
  };
}

type Filters = NonNullable<ReturnType<typeof readDocumentListFilters>>;
type Row = { id: string; title: string; updatedAt: Date; revision: number; content: Prisma.JsonValue; ownerId: string };

export async function listFilteredDocuments(clubId: string, owner: string | { in: string[] } | undefined, filters: Filters, cursor: string | null) {
  const ownerScope = owner === undefined ? Prisma.empty
    : typeof owner === "string" ? Prisma.sql`AND d.owner_id = ${owner}` : Prisma.sql`AND FALSE`;
  const scoped = Prisma.sql`
    WITH eligible AS MATERIALIZED (
      SELECT d.id, d.club_id,
        NULLIF(left(btrim(d.content #>> '{session,date}'), 10), '') AS plan_date,
        left(btrim(d.content #>> '{session,period}'), 100) AS period,
        left(btrim(d.content #>> '{session,gameMoment}'), 160) AS game_moment,
        left(btrim(d.content #>> '{session,microcycle}'), 40) AS microcycle,
        left(btrim(d.content #>> '{session,group}'), 100) AS team_group
      FROM training_plan_documents d
      WHERE d.club_id = ${clubId}::uuid ${ownerScope}
    ), linked AS (
      SELECT l.document_id, array_agg(DISTINCT left(btrim(c.content->>'number'), 40)) AS numbers,
        array_agg(DISTINCT left(btrim(g.group_name), 100)) AS groups
      FROM eligible d
      JOIN training_session_documents l ON l.club_id = d.club_id AND l.document_id = d.id
      JOIN training_microcycles c ON c.id = l.cycle_id AND c.club_id = l.club_id
      JOIN training_microcycle_groups g ON g.cycle_id = l.cycle_id AND g.group_key = l.group_key
      GROUP BY l.document_id
    ), scoped AS (
      SELECT d.*, coalesce(linked.numbers, ARRAY[d.microcycle]) AS microcycles,
        coalesce(linked.groups, ARRAY[d.team_group]) AS team_groups
      FROM eligible d LEFT JOIN linked ON linked.document_id = d.id
    )`;
  const order = filters.sort === "date-asc" ? Prisma.sql`plan_date ASC NULLS LAST` : Prisma.sql`plan_date DESC NULLS LAST`;

  const [rows, options] = await Promise.all([
    prisma.$queryRaw<Row[]>`
      ${scoped}, ranked AS (
        SELECT id, row_number() OVER (ORDER BY ${order}, id DESC) AS position
        FROM scoped
        WHERE (${filters.period} = '' OR lower(period) = lower(${filters.period}))
          AND (${filters.gameMoment} = '' OR lower(game_moment) = lower(${filters.gameMoment}))
          AND (${filters.microcycle} = '' OR EXISTS (
            SELECT 1 FROM unnest(microcycles) AS m(number) WHERE lower(m.number) = lower(${filters.microcycle})
          ))
          AND (${filters.group} = '' OR EXISTS (
            SELECT 1 FROM unnest(team_groups) AS g(name) WHERE lower(g.name) = lower(${filters.group})
          ))
      )
      SELECT d.id, d.title, d.updated_at AS "updatedAt", d.revision, d.content, d.owner_id AS "ownerId"
      FROM ranked r JOIN training_plan_documents d ON d.id = r.id
      WHERE r.position > ${cursor
        ? Prisma.sql`(SELECT position FROM ranked WHERE id = ${cursor}::uuid)`
        : Prisma.sql`0`}
      ORDER BY r.position LIMIT 26`,
    cursor ? Promise.resolve(undefined) : prisma.$queryRaw<{ field: DocumentFacet; value: string; label: string }[]>`
      ${scoped}, labels AS (
        SELECT 'period' AS field, period AS label FROM scoped
        UNION ALL SELECT 'gameMoment', game_moment FROM scoped
        UNION ALL SELECT 'microcycle', unnest(microcycles) FROM scoped
        UNION ALL SELECT 'group', unnest(team_groups) FROM scoped
      )
      SELECT field, lower(label) AS value, min(label) AS label
      FROM labels WHERE label <> '' GROUP BY field, lower(label)`,
  ]);

  const facets: DocumentFacets = { period: [], gameMoment: [], microcycle: [], group: [] };
  for (const { field, value, label } of options ?? []) facets[field].push({ value, label });
  for (const field of documentFacets) facets[field].sort((a, b) => a.label.localeCompare(b.label, "bg", { numeric: true }));
  return { rows, facets: options ? facets : undefined };
}

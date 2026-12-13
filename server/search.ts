import { sql } from "drizzle-orm";
import { type Point, type Incident } from "@/lib/domain";
import { rows, geo, type Tx, coords } from "./store";
import { thresholds } from "./config";
export type Match = {
  id: string;
  summary: string;
  category: string;
  meters: number;
  similarity: number;
  lexical: number;
  occurred: Date;
  repeated: boolean;
  identity_match?: boolean;
  media_match?: boolean;
  text_match?: boolean;
  embedded?: boolean;
};
export type Query = {
  id: string;
  point?: Point;
  category: Incident["category"];
  occurred: Date;
  summary: string;
  vector: number[] | null;
};
export const vector = (v: number[] | null) =>
  sql`${v ? JSON.stringify(v) : null}::vector`;
export async function candidates(q: Query, t?: Tx) {
  if (!q.point || q.category === "Unknown") return [];
  const { radius, minutes } = thresholds(q.category),
    p = geo(q.point);
  return rows<Match>(
    sql`select i.id,i.category,i.summary,i.occurred,ST_Distance(point,${p}) meters,
 e.embedding is not null and ${q.vector !== null} as embedded,
 exists(select 1 from incident_reports l join reports r on r.id=l.report_id join reports n on n.id=${q.id} where l.incident_id=i.id and (r.owner=n.owner or r.sender=n.sender)) identity_match,
 exists(select 1 from incident_reports l join reports r on r.id=l.report_id join reports n on n.id=${q.id} where l.incident_id=i.id and r.fingerprint=n.fingerprint) text_match,
 exists(select 1 from incident_reports l join report_evidence a on a.report_id=l.report_id join report_evidence b on a.hash=b.hash where l.incident_id=i.id and b.report_id=${q.id}) media_match,
 coalesce(1-(e.embedding <=> ${vector(q.vector)}),0) similarity,
 ts_rank(to_tsvector('simple',summary),plainto_tsquery('simple',${q.summary})) lexical,
 exists(select 1 from incident_reports l join reports r on r.id=l.report_id join reports n on n.id=${q.id}
 where l.incident_id=i.id and (r.fingerprint=n.fingerprint or r.owner=n.owner or r.sender=n.sender or exists(select 1 from report_evidence a join report_evidence b on b.hash=a.hash where a.report_id=r.id and b.report_id=n.id))) repeated
 from incidents i left join incident_embeddings e on e.incident_id=i.id
 where status not in ('Merged','Resolved') and verification!='Rejected' and ST_DWithin(point,${p},${radius})
 and abs(extract(epoch from (i.occurred-${q.occurred}::timestamptz)))<=${minutes * 60}
 order by (i.category=${q.category}) desc,similarity desc,lexical desc,meters limit 12`,
    t,
  );
}
export function eligible(q: Query, m: Match) {
  const { radius, minutes, similarity } = thresholds(q.category);
  return (
    Boolean(q.point) &&
    q.category !== "Unknown" &&
    q.category === m.category &&
    m.meters <= radius &&
    Math.abs(new Date(q.occurred).getTime() - new Date(m.occurred).getTime()) <=
      minutes * 60000 &&
    (m.similarity >= similarity || m.lexical > 0 || m.summary === q.summary)
  );
}
export async function guidance(category: string, v: number[] | null = null) {
  return rows<{ id: string; body: string; url: string }>(
    sql`select c.id,c.body,d.url from knowledge_chunks c join knowledge_documents d on d.id=c.document where c.category in ('Unknown',${category}) order by embedding <=> ${vector(v)} nulls last limit 6`,
  );
}
export async function directory(
  category: string | null,
  point?: Point,
  admin = false,
  offset = 0,
) {
  const p = geo(point);
  return rows(
    sql`select id,name,kind,contact,url,verified,categories,availability,verified_at,authority,capacity,accessibility,fresh_hours,case when not verified or verified_at is null then 'Unknown' when verified_at+fresh_hours*interval '1 hour'<=now() then 'Stale' else availability end freshness,${coords(sql`point`)} point,ST_Distance(point,${p}) distance from resources where (${admin} or verified) and (${!category || category === "Unknown"} or ${category} = any(categories)) and (${!point} or point is null or ST_DWithin(point,${p},50000)) order by distance nulls first,name limit 100 offset ${offset}`,
  );
}

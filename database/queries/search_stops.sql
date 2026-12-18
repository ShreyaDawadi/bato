-- Stop autocomplete: active stops whose English name, Nepali name or alias
-- contains the typed text. At most $3 results.
--
-- $1 = typed text, lower case with single spaces (used for ranking)
-- $2 = the same text with LIKE wildcards escaped (used for matching)
WITH matches AS (
  SELECT id AS stop_id, lower(name) AS text, NULL::text AS alias
  FROM stops WHERE is_active AND lower(name) LIKE '%' || $2::text || '%'
  UNION ALL
  SELECT id, lower(name_ne), NULL
  FROM stops WHERE is_active AND lower(name_ne) LIKE '%' || $2::text || '%'
  UNION ALL
  SELECT stop_id, normalized_alias, alias
  FROM stop_aliases WHERE normalized_alias LIKE '%' || $2::text || '%'
),
ranked AS (
  SELECT stop_id, alias,
         CASE
           WHEN text = $1::text                   THEN 0  -- the whole name
           WHEN starts_with(text, $1::text)       THEN 1  -- start of the name
           WHEN strpos(text, ' ' || $1::text) > 0 THEN 2  -- start of a later word
           ELSE 3                                         -- inside a word
         END AS rank
  FROM matches
),
-- A stop can match several ways; keep the best, preferring its real name.
best AS (
  SELECT DISTINCT ON (stop_id) stop_id, alias, rank
  FROM ranked
  ORDER BY stop_id, rank, alias NULLS FIRST
)
SELECT s.id, s.name, s.name_ne AS "nameNe", s.area, s.municipality, s.landmark,
       s.verification_status AS "verificationStatus",
       best.alias AS "matchedAlias"
FROM best
JOIN stops s ON s.id = best.stop_id AND s.is_active
ORDER BY best.rank, s.name, s.id
LIMIT $3;

ALTER TABLE "contenus" ADD COLUMN "zones" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
-- Les contenus déjà saisis deviennent des zones : l'image au fond, puis le titre et le message.
UPDATE "contenus" SET "zones" = (
  WITH reglage AS (
    SELECT
      CASE WHEN "image" IS NULL THEN 34 ELSE 14 END AS h_titre,
      CASE WHEN "image" IS NULL THEN 22 ELSE 10 END AS h_message,
      CASE WHEN "image" IS NULL THEN 50 ELSE 100 END AS centre,
      CASE WHEN "image" IS NULL THEN NULL ELSE "couleur" END AS fond,
      CASE WHEN ('x' || substr("couleur", 2, 2))::bit(8)::int * 0.299
              + ('x' || substr("couleur", 4, 2))::bit(8)::int * 0.587
              + ('x' || substr("couleur", 6, 2))::bit(8)::int * 0.114 > 150
        THEN '#111111' ELSE '#ffffff' END AS encre
  ), textes AS (
    SELECT 1 AS rang, 'titre' AS id, "titre" AS texte, true AS gras, h_titre AS h, 0 AS decalage,
      reglage.*, CASE WHEN "message" = '' THEN h_titre ELSE h_titre + h_message END AS total
    FROM reglage WHERE "titre" <> ''
    UNION ALL
    SELECT 2, 'message', "message", false, h_message, CASE WHEN "titre" = '' THEN 0 ELSE h_titre END,
      reglage.*, CASE WHEN "titre" = '' THEN h_message ELSE h_titre + h_message END
    FROM reglage WHERE "message" <> ''
  ), zones AS (
    SELECT 0 AS rang, jsonb_build_object(
      'id', 'image', 'type', 'image', 'image', "image", 'ajustement', 'floue',
      'opacite', 100, 'arrondi', 0,
      'places', jsonb_build_object(
        'portrait', '{"x":0,"y":0,"l":100,"h":100,"rotation":0}'::jsonb,
        'paysage', '{"x":0,"y":0,"l":100,"h":100,"rotation":0}'::jsonb
      )
    ) AS zone
    WHERE "image" IS NOT NULL
    UNION ALL
    SELECT rang, jsonb_build_object(
      'id', id, 'type', 'texte', 'texte', texte, 'couleur', encre, 'fond', fond,
      'police', 'inter', 'gras', gras, 'italique', false, 'alignement', 'centre',
      'vertical', 'milieu', 'tailles', NULL, 'opacite', 100, 'arrondi', 0,
      'places', (
        SELECT jsonb_object_agg(format, jsonb_build_object(
          'x', 5, 'l', 90, 'h', h, 'rotation', 0,
          'y', decalage + greatest(5, least(95 - total,
            coalesce(("positions" -> format ->> 'y')::numeric, centre) - total / 2.0))
        )) FROM unnest(ARRAY['portrait', 'paysage']) AS format
      )
    ) FROM textes
  )
  SELECT coalesce(jsonb_agg(zone ORDER BY rang), '[]'::jsonb) FROM zones
);

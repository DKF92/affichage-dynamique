CREATE TABLE "affichages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entreprise_id" uuid NOT NULL,
	"nom" text NOT NULL,
	"cle" text DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 12) NOT NULL,
	"sans_cle" boolean DEFAULT false NOT NULL,
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "affichages_cle_unique" UNIQUE("cle")
);
--> statement-breakpoint
-- Chaque entreprise garde son affichage actuel. Il reprend la clé de l'entreprise : les écrans déjà
-- installés continuent de fonctionner sans rien changer.
INSERT INTO "affichages" ("entreprise_id", "nom", "cle", "sans_cle") SELECT "id", 'Affichage principal', "cle_ecran", "ecrans_sans_cle" FROM "entreprises";--> statement-breakpoint
ALTER TABLE "contenus" ADD COLUMN "affichage_id" uuid;--> statement-breakpoint
UPDATE "contenus" SET "affichage_id" = "affichages"."id" FROM "affichages" WHERE "affichages"."entreprise_id" = "contenus"."entreprise_id";--> statement-breakpoint
ALTER TABLE "contenus" ALTER COLUMN "affichage_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "affichages" ADD CONSTRAINT "affichages_entreprise_id_entreprises_id_fk" FOREIGN KEY ("entreprise_id") REFERENCES "public"."entreprises"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "affichages_entreprise" ON "affichages" USING btree ("entreprise_id");--> statement-breakpoint
ALTER TABLE "contenus" ADD CONSTRAINT "contenus_affichage_id_affichages_id_fk" FOREIGN KEY ("affichage_id") REFERENCES "public"."affichages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
DROP INDEX "contenus_entreprise";--> statement-breakpoint
CREATE INDEX "contenus_affichage" ON "contenus" USING btree ("affichage_id","version");--> statement-breakpoint
ALTER TABLE "entreprises" DROP COLUMN "cle_ecran";--> statement-breakpoint
ALTER TABLE "entreprises" DROP COLUMN "ecrans_sans_cle";

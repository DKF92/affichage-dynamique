CREATE TABLE "medias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entreprise_id" uuid NOT NULL,
	"auteur_id" uuid,
	"nom" text NOT NULL,
	"etat" text DEFAULT 'attente' NOT NULL,
	"probleme" text,
	"type" text,
	"adresse" text,
	"apercu" text,
	"largeur" integer,
	"hauteur" integer,
	"duree" real,
	"poids" bigint NOT NULL,
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "medias" ADD CONSTRAINT "medias_entreprise_id_entreprises_id_fk" FOREIGN KEY ("entreprise_id") REFERENCES "public"."entreprises"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medias" ADD CONSTRAINT "medias_auteur_id_utilisateurs_id_fk" FOREIGN KEY ("auteur_id") REFERENCES "public"."utilisateurs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "medias_entreprise" ON "medias" USING btree ("entreprise_id","cree_le");
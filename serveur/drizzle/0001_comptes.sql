CREATE TABLE "entreprises" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nom" text NOT NULL,
	"cle_ecran" text DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 12) NOT NULL,
	"ecrans_sans_cle" boolean DEFAULT false NOT NULL,
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entreprises_cle_ecran_unique" UNIQUE("cle_ecran")
);
--> statement-breakpoint
CREATE TABLE "journal" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "journal_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"entreprise_id" uuid NOT NULL,
	"quand" timestamp with time zone DEFAULT now() NOT NULL,
	"qui" text NOT NULL,
	"action" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "liens" (
	"empreinte" text PRIMARY KEY NOT NULL,
	"utilisateur_id" uuid NOT NULL,
	"expire_le" timestamp with time zone NOT NULL,
	CONSTRAINT "liens_utilisateur_id_unique" UNIQUE("utilisateur_id")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"empreinte" text PRIMARY KEY NOT NULL,
	"utilisateur_id" uuid NOT NULL,
	"expire_le" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "utilisateurs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entreprise_id" uuid NOT NULL,
	"nom" text NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"mot_de_passe" text,
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- Installation d'avant les comptes : ses contenus vont dans une entreprise que la première
-- personne inscrite reprendra. Ses écrans, qui n'ont pas de clé, continuent de fonctionner.
INSERT INTO "entreprises" ("nom", "ecrans_sans_cle") SELECT 'Mon entreprise', true WHERE EXISTS (SELECT 1 FROM "contenus");--> statement-breakpoint
ALTER TABLE "contenus" ADD COLUMN "entreprise_id" uuid;--> statement-breakpoint
UPDATE "contenus" SET "entreprise_id" = (SELECT "id" FROM "entreprises");--> statement-breakpoint
ALTER TABLE "contenus" ALTER COLUMN "entreprise_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "contenus" ADD COLUMN "auteur_id" uuid;--> statement-breakpoint
ALTER TABLE "journal" ADD CONSTRAINT "journal_entreprise_id_entreprises_id_fk" FOREIGN KEY ("entreprise_id") REFERENCES "public"."entreprises"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "liens" ADD CONSTRAINT "liens_utilisateur_id_utilisateurs_id_fk" FOREIGN KEY ("utilisateur_id") REFERENCES "public"."utilisateurs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_utilisateur_id_utilisateurs_id_fk" FOREIGN KEY ("utilisateur_id") REFERENCES "public"."utilisateurs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "utilisateurs" ADD CONSTRAINT "utilisateurs_entreprise_id_entreprises_id_fk" FOREIGN KEY ("entreprise_id") REFERENCES "public"."entreprises"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "journal_entreprise" ON "journal" USING btree ("entreprise_id","id");--> statement-breakpoint
CREATE INDEX "sessions_utilisateur" ON "sessions" USING btree ("utilisateur_id");--> statement-breakpoint
CREATE UNIQUE INDEX "utilisateurs_equipe" ON "utilisateurs" USING btree ("entreprise_id","email");--> statement-breakpoint
CREATE UNIQUE INDEX "utilisateurs_connexion" ON "utilisateurs" USING btree ("email") WHERE "utilisateurs"."mot_de_passe" is not null;--> statement-breakpoint
ALTER TABLE "contenus" ADD CONSTRAINT "contenus_entreprise_id_entreprises_id_fk" FOREIGN KEY ("entreprise_id") REFERENCES "public"."entreprises"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contenus" ADD CONSTRAINT "contenus_auteur_id_utilisateurs_id_fk" FOREIGN KEY ("auteur_id") REFERENCES "public"."utilisateurs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contenus_entreprise" ON "contenus" USING btree ("entreprise_id","version");
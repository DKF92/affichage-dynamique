CREATE TABLE "ecrans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entreprise_id" uuid NOT NULL,
	"nom" text NOT NULL,
	"affichage_id" uuid,
	"empreinte" text NOT NULL,
	"vu_le" timestamp with time zone DEFAULT now() NOT NULL,
	"cree_le" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ecrans_empreinte_unique" UNIQUE("empreinte")
);
--> statement-breakpoint
ALTER TABLE "ecrans" ADD CONSTRAINT "ecrans_entreprise_id_entreprises_id_fk" FOREIGN KEY ("entreprise_id") REFERENCES "public"."entreprises"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ecrans" ADD CONSTRAINT "ecrans_affichage_id_affichages_id_fk" FOREIGN KEY ("affichage_id") REFERENCES "public"."affichages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ecrans_entreprise" ON "ecrans" USING btree ("entreprise_id");
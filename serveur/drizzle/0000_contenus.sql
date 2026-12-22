CREATE TABLE "contenus" (
	"version" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "contenus_version_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"titre" text NOT NULL,
	"message" text NOT NULL,
	"couleur" text NOT NULL,
	"image" text,
	"positions" jsonb NOT NULL,
	"valide_le" timestamp with time zone DEFAULT now() NOT NULL
);

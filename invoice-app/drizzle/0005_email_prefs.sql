CREATE TABLE "email_prefs" (
	"user_id" text PRIMARY KEY NOT NULL,
	"nudge_sent_at" timestamp,
	"unsubscribed_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "email_prefs" ADD CONSTRAINT "email_prefs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
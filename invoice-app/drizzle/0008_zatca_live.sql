CREATE TABLE "zatca_replaced_documents" (
	"id" text PRIMARY KEY NOT NULL,
	"invoice_id" text NOT NULL,
	"egs_unit_id" text NOT NULL,
	"icv" integer NOT NULL,
	"pih" text NOT NULL,
	"zatca_uuid" uuid NOT NULL,
	"invoice_hash" text NOT NULL,
	"signed_xml_key" text NOT NULL,
	"status" "zatca_status" NOT NULL,
	"last_error" jsonb,
	"signed_at" timestamp,
	"replaced_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "egs_units" ADD COLUMN "vat_number" text;--> statement-breakpoint
ALTER TABLE "egs_units" ADD COLUMN "auto_send" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "egs_units" ADD COLUMN "credential_rejected_at" timestamp;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "zatca_parties" jsonb;--> statement-breakpoint
ALTER TABLE "zatca_replaced_documents" ADD CONSTRAINT "zatca_replaced_documents_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zatca_replaced_documents" ADD CONSTRAINT "zatca_replaced_documents_egs_unit_id_egs_units_id_fk" FOREIGN KEY ("egs_unit_id") REFERENCES "public"."egs_units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "zatca_replaced_documents_unit_icv_unique" ON "zatca_replaced_documents" USING btree ("egs_unit_id","icv");--> statement-breakpoint
CREATE UNIQUE INDEX "egs_units_business_env_active_unique" ON "egs_units" USING btree ("business_id","env") WHERE status = 'active';
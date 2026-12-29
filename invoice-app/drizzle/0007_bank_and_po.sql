ALTER TABLE "businesses" ADD COLUMN "bank_name" text;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "iban" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "po_number" text;
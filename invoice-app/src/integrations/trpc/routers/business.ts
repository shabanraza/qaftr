import { eq } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { db } from "#/db";
import { businesses, user } from "#/db/schema";
import { ownerIsPro } from "#/lib/billing/plan";
import { isSaudiIban, normalizeIban } from "#/lib/workspace/iban";
import { prepareBusinessProfile, profileErrorMessage } from "#/lib/zatca/party-input";
import { createTRPCRouter, protectedProcedure } from "../init";

const optionalText = z.string().max(200).nullish();

const upsertInput = z.object({
  nameAr: z.string().min(1).max(200),
  nameEn: optionalText,
  vatNumber: optionalText,
  address: z.string().max(500).optional(),
  logoUrl: z.string().optional(),
  defaultLanguage: z.enum(["ar", "en"]).default("ar"),
  // ZATCA Phase 2 seller identity and national address. Optional on save;
  // readiness is checked separately before onboarding.
  crNumber: optionalText,
  street: optionalText,
  buildingNumber: optionalText,
  additionalNumber: optionalText,
  district: optionalText,
  city: optionalText,
  postalCode: optionalText,
  bankName: z.string().trim().max(100).nullish(),
  iban: z.string().transform(normalizeIban).refine((v) => !v || isSaudiIban(v), "INVALID_IBAN").nullish(),
});

const uploadLogoInput = z.object({
  /** Base64 data URL — max ~300KB */
  dataUrl: z.string().regex(/^data:image\/(png|jpeg|webp);base64,/),
});

export const businessRouter = createTRPCRouter({
  get: protectedProcedure.query(async ({ ctx }) => {
    const rows = await db
      .select()
      .from(businesses)
      .where(eq(businesses.ownerId, ctx.userId))
      .limit(1);
    return rows[0] ?? null;
  }),

  upsert: protectedProcedure.input(upsertInput).mutation(async ({ ctx, input: raw }) => {
    const { nameAr, nameEn, vatNumber, crNumber, street, buildingNumber, additionalNumber, district, city, postalCode, ...rest } = raw;
    const prepared = prepareBusinessProfile({
      nameAr, nameEn, vatNumber, crNumber, street, buildingNumber, additionalNumber, district, city, postalCode,
    });
    if (!prepared.ok) {
      throw new TRPCError({ code: "BAD_REQUEST", message: profileErrorMessage(prepared.issues) });
    }
    const input = { ...rest, ...prepared.values, nameAr: prepared.values.nameAr ?? nameAr.trim() };

    const existing = await db
      .select({ id: businesses.id })
      .from(businesses)
      .where(eq(businesses.ownerId, ctx.userId))
      .limit(1);

    if (existing.length > 0 && existing[0]) {
      const [updated] = await db
        .update(businesses)
        .set({ ...input, updatedAt: new Date() })
        .where(eq(businesses.id, existing[0].id))
        .returning();
      return updated;
    }

    const [created] = await db
      .insert(businesses)
      .values({ id: crypto.randomUUID(), ownerId: ctx.userId, ...input })
      .returning();
    return created;
  }),

  /** Payment reminders to customers: Pro, and the owner's address confirmed (customers reply to it). */
  setPaymentReminders: protectedProcedure.input(z.object({ on: z.boolean() })).mutation(async ({ ctx, input }) => {
    if (input.on) {
      if (!(await ownerIsPro(ctx.userId))) throw new TRPCError({ code: "FORBIDDEN", message: "PRO_REQUIRED" });
      const [owner] = await db.select({ emailVerified: user.emailVerified }).from(user).where(eq(user.id, ctx.userId)).limit(1);
      if (!owner?.emailVerified) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "EMAIL_NOT_VERIFIED" });
    }
    const [saved] = await db
      .update(businesses)
      .set({ paymentReminders: input.on, updatedAt: new Date() })
      .where(eq(businesses.ownerId, ctx.userId))
      .returning({ paymentReminders: businesses.paymentReminders });
    if (!saved) throw new TRPCError({ code: "BAD_REQUEST", message: "BUSINESS_REQUIRED" });
    return { on: saved.paymentReminders };
  }),

  uploadLogo: protectedProcedure.input(uploadLogoInput).mutation(async ({ ctx, input }) => {
    if (input.dataUrl.length > 400_000) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "LOGO_TOO_LARGE" });
    }

    const existing = await db
      .select({ id: businesses.id })
      .from(businesses)
      .where(eq(businesses.ownerId, ctx.userId))
      .limit(1);

    if (!existing[0]) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "BUSINESS_REQUIRED" });
    }

    const [updated] = await db
      .update(businesses)
      .set({ logoUrl: input.dataUrl, updatedAt: new Date() })
      .where(eq(businesses.id, existing[0].id))
      .returning();

    return updated;
  }),
});

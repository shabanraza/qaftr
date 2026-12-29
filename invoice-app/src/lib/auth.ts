import { betterAuth } from "better-auth/minimal";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { bearer } from "better-auth/plugins";
import { db } from "../db";
import * as schema from "../db/schema";
import { sendResetPassword, sendWelcome } from "./email/auth-hooks";
import { runInBackground } from "./email/background";

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:9000",
  trustedOrigins: [
    "http://localhost:9000",
    "http://localhost:8081",
    "exp://",
    "qaftr://",
  ],
  advanced: {
    // Mobile and Expo web clients don't always send Origin / Sec-Fetch headers.
    disableCSRFCheck: true,
    // Emails go out after the response (Worker waitUntil), so reset and signup
    // answer at the same speed whether or not an email is sent.
    backgroundTasks: { handler: (promise) => void runInBackground(promise) },
  },
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
  }),
  emailAndPassword: {
    enabled: true,
    // Login never waits on verification: the welcome email carries the verify
    // link, and an unverified address can still sign in.
    requireEmailVerification: false,
    sendResetPassword: ({ user, url }) => sendResetPassword({ user, url }),
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    // People often open a welcome email hours later; the default is 1 hour.
    expiresIn: 24 * 60 * 60,
    sendVerificationEmail: ({ user, url }) => sendWelcome({ user, url }),
  },
  session: {
    // Signed session cookie (5 min): get-session and every tRPC call skip the
    // DB session lookup while it is fresh. Revoked sessions expire within 5 min.
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  plugins: [
    // bearer() lets the mobile app send Authorization: Bearer <token>
    bearer(),
    // Must be last so Set-Cookie headers are forwarded correctly.
    tanstackStartCookies(),
  ],
});

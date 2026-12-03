import { boolean, integer, jsonb, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import type { Ledger } from "../core";

// A Ledgerly account. Sandboxes are workspaces made for one recount; they never send anything.
// The ledger (customers and invoices) is kept as one JSON document per workspace: it's a demo.
export const workspaces = pgTable("workspaces", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  sandbox: boolean("sandbox").notNull().default(false),
  runId: text("run_id"),
  state: jsonb("state").$type<Ledger>().notNull(),
  // The last recount batch applied and what it produced (retry-safe, saved together with the state).
  lastSeq: integer("last_seq").notNull().default(0),
  lastOutputs: jsonb("last_outputs").$type<unknown[]>().notNull().default([]),
  outputsTotal: integer("outputs_total").notNull().default(0),
  promotedAt: timestamp("promoted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

// Reminder emails the real product sent (in this demo they're logged, not mailed).
export const sentReminders = pgTable("sent_reminders", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  invoiceId: text("invoice_id").notNull(),
  step: integer("step").notNull(),
  to: text("to").notNull(),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull(),
});

// "Make it real": a one-time link for the buyer to set a password on their new account.
export const joinTokens = pgTable("join_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  email: text("email").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

// OldBooks, Acme Supply's old tool: business that happened after the export ("advance one day").
export const oldbooksExtra = pgTable("oldbooks_extra", {
  id: serial("id").primaryKey(),
  kind: text("kind").$type<"invoice" | "payment" | "activity">().notNull(),
  data: jsonb("data").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Workspace = typeof workspaces.$inferSelect;
export type User = typeof users.$inferSelect;

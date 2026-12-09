import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
export const requests = sqliteTable("jewelry_requests", {
  reference: text("reference").primaryKey(),
  payloadHash: text("payload_hash").notNull(),
  createdAt: text("created_at").notNull(),
  customer: text("customer").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull(),
  language: text("language").notNull(),
  items: text("items").notNull(),
  total: integer("total").notNull()
});

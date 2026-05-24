import { int, mysqlEnum, mysqlTable, text, timestamp, varchar, bigint, json } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * 八字排盘历史记录表
 * 存储用户的排盘输入和结果摘要
 */
export const baziRecords = mysqlTable("bazi_records", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  /** single = 单人排盘, couple = 双人合盘 */
  type: mysqlEnum("type", ["single", "couple"]).notNull(),
  /** 第一人姓名 */
  name1: varchar("name1", { length: 64 }).notNull(),
  /** 第二人姓名（合盘时使用） */
  name2: varchar("name2", { length: 64 }),
  /** 排盘输入参数（JSON） */
  inputData: json("inputData").notNull(),
  /** 排盘结果摘要（JSON，存储命主日柱、五行分布等关键字段） */
  resultSummary: json("resultSummary"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type BaziRecord = typeof baziRecords.$inferSelect;
export type InsertBaziRecord = typeof baziRecords.$inferInsert;

import { boolean, index, integer, jsonb, pgTable, primaryKey, serial, text, timestamp } from "drizzle-orm/pg-core";

export interface SaveData {
  appearance?: Record<string, string>;
  unlocked?: string[];
  palette?: string[];
  presets?: { name: string; ops: unknown[] }[];
  settings?: Record<string, unknown>;
  tutorialDone?: boolean;
}
export interface MissionState {
  daily?: { key: string; progress: Record<string, number>; claimed: string[] };
  weekly?: { key: string; progress: Record<string, number>; claimed: string[] };
}
export interface SeasonState {
  id: string;
  points: number;
  claimed: number[];
}

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash"),
  isGuest: boolean("is_guest").notNull().default(false),
  xp: integer("xp").notNull().default(0),
  coins: integer("coins").notNull().default(100),
  wins: integer("wins").notNull().default(0),
  catches: integer("catches").notNull().default(0),
  survivals: integer("survivals").notNull().default(0),
  data: jsonb("data").$type<SaveData>().notNull().default({}),
  stats: jsonb("stats").$type<Record<string, unknown>>().notNull().default({}),
  achievements: jsonb("achievements").$type<Record<string, string>>().notNull().default({}),
  missions: jsonb("missions").$type<MissionState>().notNull().default({}),
  season: jsonb("season").$type<SeasonState>(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  token: text("token").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/** status "pending": userId asked friendId. status "accepted": stored once. */
export const friendships = pgTable(
  "friendships",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    friendId: integer("friend_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("pending"),
  },
  (t) => [primaryKey({ columns: [t.userId, t.friendId] })],
);

export const relations = pgTable(
  "user_relations",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    targetId: integer("target_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // "block" | "mute"
  },
  (t) => [primaryKey({ columns: [t.userId, t.targetId, t.kind] })],
);

export const reports = pgTable("reports", {
  id: serial("id").primaryKey(),
  reporterId: integer("reporter_id").notNull(),
  targetUserId: integer("target_user_id"),
  mapId: integer("map_id"),
  reason: text("reason").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const matchPlayers = pgTable(
  "match_players",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    mode: text("mode").notNull(),
    mapName: text("map_name").notNull(),
    duration: integer("duration").notNull(),
    players: integer("players").notNull(),
    score: integer("score").notNull(),
    catches: integer("catches").notNull(),
    survived: boolean("survived").notNull(),
    won: boolean("won").notNull(),
    xp: integer("xp").notNull(),
    coins: integer("coins").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("match_players_user_idx").on(t.userId)],
);

export const maps = pgTable("maps", {
  id: serial("id").primaryKey(),
  ownerId: integer("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  data: jsonb("data").$type<unknown>().notNull(),
  published: boolean("published").notNull().default(false),
  hidden: boolean("hidden").notNull().default(false),
  plays: integer("plays").notNull().default(0),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const mapRatings = pgTable(
  "map_ratings",
  {
    mapId: integer("map_id")
      .notNull()
      .references(() => maps.id, { onDelete: "cascade" }),
    userId: integer("user_id").notNull(),
    stars: integer("stars").notNull(),
  },
  (t) => [primaryKey({ columns: [t.mapId, t.userId] })],
);

export const mapFavourites = pgTable(
  "map_favourites",
  {
    mapId: integer("map_id")
      .notNull()
      .references(() => maps.id, { onDelete: "cascade" }),
    userId: integer("user_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.mapId, t.userId] })],
);

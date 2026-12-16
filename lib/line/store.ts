import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID } from "@/lib/deploy/guard";
import { linePlatform } from "./platform";
import { rateLimit } from "@/lib/rate-limit";
import type { ChannelRow, EventRow, LineDeps, LineStore, PersonRow } from "./handlers";
import type { Database } from "@/lib/db/types";

/**
 * The LINE tables (migration 0075), read and written with the service role —
 * they have no RLS policies, so nothing else can reach the secrets in them.
 */

type Channel = Database["public"]["Tables"]["fittbuilder_line_channels"]["Row"];

const db = () => createAdminClient();

/** The data of a call that must not fail; null only where the query itself may find nothing. */
function must<T>(result: { data: T | null; error: { message: string } | null }, what: string): T | null {
  if (result.error) throw new Error(`LINE store: ${what}: ${result.error.message}`);
  return result.data;
}

const toChannel = (r: Channel): ChannelRow => ({
  id: r.id,
  projectId: r.project_id,
  botUserId: r.bot_user_id,
  botBasicId: r.bot_basic_id,
  botName: r.bot_name,
  botPicture: r.bot_picture,
  secret: r.channel_secret,
  token: r.access_token,
  keyHash: r.key_hash,
  connectedAt: r.connected_at,
});

const EVENT_COLUMNS = "id, direction, kind, line_user_id, text, happened_at";
type EventCols = { id: number; direction: "in" | "out"; kind: "message" | "follow" | "unfollow"; line_user_id: string; text: string; happened_at: string };
const toEvent = (r: EventCols): EventRow => ({ id: r.id, direction: r.direction, kind: r.kind, userId: r.line_user_id, text: r.text, at: r.happened_at });

export const lineStore: LineStore = {
  async channel(id) {
    if (!UUID.test(id)) return null;
    const row = must(await db().from("fittbuilder_line_channels").select("*").eq("id", id).maybeSingle(), "channel");
    return row ? toChannel(row) : null;
  },

  async channelOfProject(projectId) {
    if (!UUID.test(projectId)) return null;
    const row = must(await db().from("fittbuilder_line_channels").select("*").eq("project_id", projectId).maybeSingle(), "channel of project");
    return row ? toChannel(row) : null;
  },

  async replaceChannel(row) {
    must(await db().from("fittbuilder_line_channels").delete().eq("project_id", row.projectId), "remove earlier channel");
    const saved = must(
      await db()
        .from("fittbuilder_line_channels")
        .insert({
          project_id: row.projectId,
          bot_user_id: row.botUserId,
          bot_basic_id: row.botBasicId,
          bot_name: row.botName,
          bot_picture: row.botPicture,
          channel_secret: row.secret,
          access_token: row.token,
          key_hash: row.keyHash,
          connected_by: row.connectedBy,
        })
        .select("*")
        .single(),
      "save channel"
    );
    return toChannel(saved!);
  },

  async removeChannel(projectId) {
    const gone = must(await db().from("fittbuilder_line_channels").delete().eq("project_id", projectId).select("id"), "remove channel");
    return (gone ?? []).length > 0;
  },

  async addInbound(channelId, events) {
    if (events.length === 0) return;
    must(
      await db()
        .from("fittbuilder_line_events")
        .upsert(
          events.map((e) => ({
            channel_id: channelId,
            event_id: e.eventId,
            direction: "in" as const,
            kind: e.kind,
            line_user_id: e.userId,
            text: e.text.slice(0, 5000),
            reply_token: e.replyToken,
            happened_at: new Date(e.at || Date.now()).toISOString(),
          })),
          { onConflict: "channel_id,event_id", ignoreDuplicates: true }
        ),
      "add events"
    );
  },

  async sweep(channelId, before) {
    must(await db().from("fittbuilder_line_events").delete().eq("channel_id", channelId).lt("created_at", before.toISOString()), "sweep");
  },

  async eventsAfter(channelId, afterId, limit) {
    const rows = must(
      await db().from("fittbuilder_line_events").select(EVENT_COLUMNS).eq("channel_id", channelId).gt("id", afterId).order("id", { ascending: true }).limit(limit),
      "events"
    );
    return ((rows ?? []) as EventCols[]).map(toEvent);
  },

  async people(channelId, userIds) {
    if (userIds.length === 0) return [];
    const rows = must(
      await db().from("fittbuilder_line_people").select("line_user_id, display_name, picture_url").eq("channel_id", channelId).in("line_user_id", userIds),
      "people"
    );
    return (rows ?? []).map((r): PersonRow => ({ userId: r.line_user_id, name: r.display_name, picture: r.picture_url }));
  },

  async savePerson(channelId, p) {
    must(
      await db()
        .from("fittbuilder_line_people")
        .upsert(
          { channel_id: channelId, line_user_id: p.userId, display_name: p.name.slice(0, 200), picture_url: p.picture, fetched_at: new Date().toISOString() },
          { onConflict: "channel_id,line_user_id" }
        ),
      "save person"
    );
  },

  async lastInbound(channelId, userId) {
    const row = must(
      await db()
        .from("fittbuilder_line_events")
        .select("id, reply_token, created_at, reply_used_at")
        .eq("channel_id", channelId)
        .eq("line_user_id", userId)
        .eq("direction", "in")
        .eq("kind", "message")
        .order("id", { ascending: false })
        .limit(1)
        .maybeSingle(),
      "last message"
    );
    const last = row as { id: number; reply_token: string | null; created_at: string; reply_used_at: string | null } | null;
    if (!last) return null;
    return {
      id: last.id,
      replyToken: last.reply_token,
      receivedAt: Date.parse(last.created_at),
      replyUsedAt: last.reply_used_at ? Date.parse(last.reply_used_at) : null,
    };
  },

  async takeReplyToken(eventRowId) {
    const rows = must(
      await db()
        .from("fittbuilder_line_events")
        .update({ reply_used_at: new Date().toISOString() })
        .eq("id", eventRowId)
        .is("reply_used_at", null)
        .select("id"),
      "take reply token"
    );
    return (rows ?? []).length === 1;
  },

  async addOutbound(channelId, userId, text) {
    const row = must(
      await db()
        .from("fittbuilder_line_events")
        .insert({ channel_id: channelId, direction: "out", kind: "message", line_user_id: userId, text, happened_at: new Date().toISOString() })
        .select(EVENT_COLUMNS)
        .single(),
      "add reply"
    );
    return toEvent(row as unknown as EventCols);
  },
};

/** What the routes run with: the real tables, the real LINE, the real clock. */
export const lineDeps: LineDeps = {
  store: lineStore,
  platform: (token) => linePlatform(token),
  now: () => Date.now(),
  sendBudget: async (channelId) => (await rateLimit(`line-send:${channelId}`, 30)).ok,
};

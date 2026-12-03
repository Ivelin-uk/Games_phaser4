import { createClient } from "npm:@supabase/supabase-js@2";
import { Chess } from "npm:chess.js@1.4.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return jsonResponse({ error: "Sign in to move." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error("Chess move function is missing Supabase environment variables.");
    return jsonResponse({ error: "The chess server is not configured." }, 500);
  }

  const token = authorization.slice("Bearer ".length);
  const userClient = createClient(supabaseUrl, anonKey);
  const { data: userData, error: userError } = await userClient.auth.getUser(token);
  if (userError || !userData.user) return jsonResponse({ error: "Your session has expired." }, 401);

  let input: {
    game_id?: string;
    from?: string;
    to?: string;
    promotion?: string;
    expected_version?: number;
  };
  try {
    input = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid request body." }, 400);
  }

  if (
    !input.game_id
    || !/^[a-h][1-8]$/.test(input.from ?? "")
    || !/^[a-h][1-8]$/.test(input.to ?? "")
    || !Number.isInteger(input.expected_version)
  ) {
    return jsonResponse({ error: "A game, valid squares, and move version are required." }, 400);
  }
  const promotion = input.promotion ?? "q";
  if (!["q", "r", "b", "n"].includes(promotion)) {
    return jsonResponse({ error: "Invalid promotion piece." }, 400);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: game, error: gameError } = await admin
    .from("chess_games")
    .select("*")
    .eq("id", input.game_id)
    .maybeSingle();
  if (gameError) {
    console.error("Could not load chess game.", gameError);
    return jsonResponse({ error: "Could not load this game." }, 500);
  }
  if (!game || ![game.white_player, game.black_player].includes(userData.user.id)) {
    return jsonResponse({ error: "You are not a player in this game." }, 403);
  }
  if (game.status !== "active") return jsonResponse({ error: "This game is already finished." }, 409);
  if (game.version !== input.expected_version) return jsonResponse({ error: "The board changed. Refreshing the game." }, 409);

  const isWhiteTurn = game.turn === "white";
  const activePlayer = isWhiteTurn ? game.white_player : game.black_player;
  if (activePlayer !== userData.user.id) return jsonResponse({ error: "It is not your turn." }, 403);

  const chess = new Chess(game.fen);
  let move;
  try {
    move = chess.move({
      from: input.from,
      to: input.to,
      promotion,
    });
  } catch {
    return jsonResponse({ error: "That is not a legal chess move." }, 400);
  }
  if (!move) return jsonResponse({ error: "That is not a legal chess move." }, 400);

  let status = "active";
  let result: string | null = null;
  let winnerId: string | null = null;
  if (chess.isGameOver()) {
    status = "completed";
    if (chess.isCheckmate()) {
      result = isWhiteTurn ? "white_wins" : "black_wins";
      winnerId = userData.user.id;
    } else {
      result = "draw";
    }
  }

  const nextVersion = game.version + 1;
  const { error: moveError } = await admin.from("chess_moves").insert({
    game_id: game.id,
    ply: nextVersion,
    player_id: userData.user.id,
    from_square: move.from,
    to_square: move.to,
    promotion: move.promotion ?? null,
    san: move.san,
    fen_after: chess.fen(),
  });
  if (moveError) {
    if (moveError.code === "23505") return jsonResponse({ error: "The board changed. Refreshing the game." }, 409);
    console.error("Could not record chess move.", moveError);
    return jsonResponse({ error: "Could not record the move." }, 500);
  }

  const { data: updatedGame, error: updateError } = await admin
    .from("chess_games")
    .update({
      fen: chess.fen(),
      turn: chess.turn() === "w" ? "white" : "black",
      status,
      result,
      winner_id: winnerId,
      version: nextVersion,
      last_move_from: move.from,
      last_move_to: move.to,
      last_san: move.san,
      updated_at: new Date().toISOString(),
    })
    .eq("id", game.id)
    .eq("version", game.version)
    .eq("status", "active")
    .select()
    .maybeSingle();

  if (updateError || !updatedGame) {
    await admin.from("chess_moves").delete().eq("game_id", game.id).eq("ply", nextVersion);
    if (updateError) console.error("Could not update chess game.", updateError);
    return jsonResponse({ error: "The board changed. Refreshing the game." }, 409);
  }

  if (status === "completed") {
    const activity = winnerId
      ? { actor_id: winnerId, kind: "chess_win", details: "Спечели онлайн шахматен мач." }
      : { actor_id: userData.user.id, kind: "chess_draw", details: "Завърши онлайн шахматен мач наравно." };
    const { error: activityError } = await admin.from("activities").insert(activity);
    if (activityError) console.error("Could not record chess activity.", activityError);
  }

  return jsonResponse({ game: updatedGame, move: { from: move.from, to: move.to, san: move.san } });
});

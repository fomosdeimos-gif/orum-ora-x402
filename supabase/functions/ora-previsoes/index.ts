import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const VERSION = "ora-previsoes/v2";
const TARGET_8H = "non_internal_payment_event_8h_v1";
const MINIMUM = 20;
const url = Deno.env.get("SUPABASE_URL")!;
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const dbHeaders = { apikey: key, Authorization: `Bearer ${key}` };
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
  "X-ORA-PREDICTION-VERSION": VERSION,
};

async function read(path: string) {
  const response = await fetch(`${url}/rest/v1/${path}`, { headers: dbHeaders });
  if (!response.ok) throw new Error(`read_failed_${response.status}`);
  return await response.json();
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "method_not_allowed" }), { status: 405, headers: cors });
  }

  try {
    const [statsRows, latestRows] = await Promise.all([
      read("ora_previsoes_calibracao?select=*"),
      read("ora_previsoes?select=id,created_at,closes_at,model_version,decision,option_key,target_signal,predicted_probability,probability_status,data_confidence,falsifier,features&order=created_at.desc&limit=1"),
    ]);
    const raw = statsRows[0] || {};
    const latestPrediction = latestRows[0] || null;
    let latest = null;

    if (latestPrediction) {
      const resultRows = await read(
        `ora_previsao_resultados?select=observed_at,status,success,outcome_signal,outcome_value,evidence&previsao_id=eq.${latestPrediction.id}&status=in.(final,censored)&order=observed_at.desc&limit=1`,
      );
      const outcome = resultRows[0] || null;
      const secondsUntilClose = Math.ceil((new Date(latestPrediction.closes_at).getTime() - Date.now()) / 1000);
      const windowHours = Math.round(
        ((new Date(latestPrediction.closes_at).getTime() - new Date(latestPrediction.created_at).getTime()) / 3600000) * 100,
      ) / 100;
      latest = {
        ...latestPrediction,
        window_hours: windowHours,
        lifecycle_status: outcome ? outcome.status : secondsUntilClose > 0 ? "open" : "awaiting_closure",
        seconds_until_close: Math.max(0, secondsUntilClose),
        outcome,
      };
    }

    const comparableOutcomes = Number(raw.calibration_outcomes_8h || 0);
    const scoredForecasts = Number(raw.scored_forecasts_8h || 0);
    const brier8h = raw.brier_score_8h === null ? null : Number(raw.brier_score_8h);
    const totalPredictions = Number(raw.total || 0);
    const openPredictions = Number(raw.open || 0);
    const closedPredictions = Number(raw.closed || 0);
    const stats = {
      // Aliases kept for the current public client.
      total: totalPredictions,
      open: openPredictions,
      closed: closedPredictions,
      scored: scoredForecasts,
      minimum_for_calibration: MINIMUM,
      brier_score: brier8h,
      // Exact v4 names separate outcomes from probability scores.
      total_predictions: totalPredictions,
      open_predictions: openPredictions,
      closed_predictions: closedPredictions,
      awaiting_outcome: Number(raw.awaiting_outcome || 0),
      final_outcomes_all_families: Number(raw.final_outcomes_total || 0),
      calibration_target: TARGET_8H,
      calibration_window_hours: 8,
      comparable_outcomes_8h: comparableOutcomes,
      minimum_comparable_outcomes: MINIMUM,
      remaining_to_calibrate: Math.max(0, MINIMUM - comparableOutcomes),
      calibration_ready: comparableOutcomes >= MINIMUM,
      scored_probability_forecasts_8h: scoredForecasts,
      brier_score_out_of_sample_8h: brier8h,
    };

    return new Response(JSON.stringify({
      schema: VERSION,
      observed_at: new Date().toISOString(),
      append_only: true,
      probability_truth: "closed outcomes train calibration; only forecasts created with a numeric probability are Brier-scored",
      horizon_truth: "8h and 24h outcomes are separate statistical families",
      closure: {
        mode: "postgres_cron",
        check_cadence_minutes: 15,
        next_prediction_window_hours: 8,
        current_legacy_window_preserved: latest?.target_signal !== TARGET_8H,
      },
      stats,
      latest,
    }), { headers: cors });
  } catch {
    return new Response(JSON.stringify({ error: "prediction_aggregate_failed", schema: VERSION }), {
      status: 503,
      headers: cors,
    });
  }
});

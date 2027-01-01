// ==========================================
// NEXTDAY STOCK PREDICTOR
// SUPABASE CONNECTION
// ==========================================

const SUPABASE_URL = "https://ilptmuunvgrzsvudpfsn.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_3Ve_yzf2kBCwMKKltyXRrg_21bsB4ip";

// Create the Supabase client
window.supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

console.log("Supabase connected successfully.");
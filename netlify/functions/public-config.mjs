/**
 * Public configuration endpoint
 * Returns non-sensitive configuration status for the frontend
 */

export default async (req, context) => {
  try {
    const config = {
      status: "configured",
      features: {
        auth: true,
        kora: !!process.env.KORA_API_KEY,
        supabase: !!process.env.SUPABASE_URL,
      },
      timestamp: new Date().toISOString(),
    };

    return new Response(JSON.stringify(config), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=60",
      },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: "Configuration unavailable" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};

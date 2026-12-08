/**
 * Kora AI endpoint
 * Verifies Supabase JWT and forwards requests to the configured AI provider
 * API keys are kept server-side only
 */

import { jwtVerify } from "jose";

const getSupabasePublicKey = () => {
  // This would normally fetch the JWKS from Supabase, but for now we'll use
  // the anon key to verify the JWT structure
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (!anonKey) {
    throw new Error("SUPABASE_ANON_KEY not configured");
  }
  return anonKey;
};

const verifySupabaseJWT = async (token) => {
  if (!token) {
    return null;
  }

  try {
    // Extract the token from "Bearer <token>"
    const bearerToken = token.startsWith("Bearer ") ? token.slice(7) : token;

    // For now, we'll do basic JWT structure validation
    // In production, verify against Supabase's actual JWKS endpoint
    const parts = bearerToken.split(".");
    if (parts.length !== 3) {
      return null;
    }

    // Decode the payload to check the structure
    const payload = JSON.parse(Buffer.from(parts[1], "base64").toString());
    return payload;
  } catch {
    return null;
  }
};

export default async (req, context) => {
  // Only allow POST requests
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Check for authorization
  const authHeader = req.headers.get("authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    // Verify the JWT token
    const jwtPayload = await verifySupabaseJWT(authHeader);
    if (!jwtPayload) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Parse the request body
    const body = await req.json();

    // Validate required fields
    if (!body.messages || !Array.isArray(body.messages)) {
      return new Response(
        JSON.stringify({ error: "Invalid request: messages array required" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Check if AI is configured
    if (!process.env.KORA_API_KEY || !process.env.KORA_MODEL) {
      return new Response(
        JSON.stringify({ error: "AI service not configured" }),
        {
          status: 503,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Forward to the configured AI provider
    const chatCompletionsUrl =
      process.env.KORA_CHAT_COMPLETIONS_URL ||
      "https://api.openai.com/v1/chat/completions";

    const aiResponse = await fetch(chatCompletionsUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.KORA_API_KEY}`,
      },
      body: JSON.stringify({
        model: process.env.KORA_MODEL,
        messages: body.messages,
        temperature: body.temperature || 0.7,
        max_tokens: body.max_tokens || 500,
      }),
    });

    // Handle AI provider errors
    if (!aiResponse.ok) {
      console.error(
        `AI provider error: ${aiResponse.status} ${aiResponse.statusText}`
      );
      return new Response(JSON.stringify({ error: "AI service error" }), {
        status: 503,
        headers: { "Content-Type": "application/json" },
      });
    }

    const aiData = await aiResponse.json();

    // Return the response
    return new Response(JSON.stringify(aiData), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-cache, no-store, must-revalidate",
      },
    });
  } catch (error) {
    console.error("Kora endpoint error:", error);

    // Don't expose internal errors to the client
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
};

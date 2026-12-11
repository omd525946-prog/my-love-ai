
import "dotenv/config";
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { createClient } from "@supabase/supabase-js";

const app = express();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "32kb" }));
app.use(express.static("public"));

app.use(
  "/api/",
  rateLimit({
    windowMs: 60_000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false
  })
);

const {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  AI_API_URL,
  AI_API_KEY,
  AI_MODEL
} = process.env;

const configured = Boolean(
  SUPABASE_URL &&
  SUPABASE_ANON_KEY &&
  AI_API_URL &&
  AI_API_KEY &&
  AI_MODEL
);

function supabaseForToken(token) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: {
      headers: {
        Authorization: `Bearer ${token}`
      }
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  });
}

async function signedIn(req, res, next) {
  const token = (req.headers.authorization || "")
    .replace(/^Bearer\s+/i, "");

  if (!token) {
    return res.status(401).json({
      error: "আগে লগইন করো।"
    });
  }

  try {
    const client = supabaseForToken(token);
    const { data, error } = await client.auth.getUser(token);

    if (error || !data?.user) {
      return res.status(401).json({
        error: "লগইন সেশন বৈধ নয়। আবার লগইন করো।"
      });
    }

    req.user = data.user;
    req.db = client;
    next();
  } catch {
    return res.status(401).json({
      error: "লগইন যাচাই করা যায়নি।"
    });
  }
}

app.get("/api/status", (_req, res) => {
  res.json({
    configured,
    message: configured
      ? "সার্ভার সেটআপ সম্পূর্ণ"
      : "সার্ভার সেটআপ বাকি"
  });
});

app.get("/api/memory", signedIn, async (req, res) => {
  const { data, error } = await req.db
    .from("user_memories")
    .select("memory_text")
    .eq("user_id", req.user.id)
    .maybeSingle();

  if (error) {
    return res.status(500).json({
      error: "মেমোরি পড়া যায়নি। Supabase SQL সেটআপ দেখো।"
    });
  }

  res.json({
    memory: data?.memory_text || ""
  });
});

app.put("/api/memory", signedIn, async (req, res) => {
  const memory = String(req.body?.memory || "")
    .trim()
    .slice(0, 3000);

  const { error } = await req.db
    .from("user_memories")
    .upsert(
      {
        user_id: req.user.id,
        memory_text: memory,
        updated_at: new Date().toISOString()
      },
      {
        onConflict: "user_id"
      }
    );

  if (error) {
    return res.status(500).json({
      error: "মেমোরি সংরক্ষণ করা যায়নি। SQL সেটআপ যাচাই করো।"
    });
  }

  res.json({ ok: true });
});

app.post("/api/chat", signedIn, async (req, res) => {
  if (!configured) {
    return res.status(503).json({
      error: "AI ও ডেটাবেসের সার্ভার সেটআপ এখনো সম্পূর্ণ হয়নি।"
    });
  }

  const message = String(req.body?.message || "")
    .trim()
    .slice(0, 4000);

  const history = Array.isArray(req.body?.history)
    ? req.body.history.slice(-10)
    : [];

  if (!message) {
    return res.status(400).json({
      error: "একটি মেসেজ লিখো।"
    });
  }

  const { data: memRow } = await req.db
    .from("user_memories")
    .select("memory_text")
    .eq("user_id", req.user.id)
    .maybeSingle();

  const memory = memRow?.memory_text || "";

  const systemPrompt = `তুমি My Love AI, একটি নিরাপদ, বন্ধুত্বপূর্ণ বাংলা AI সহকারী। স্বাভাবিক, সম্মানজনক ও সহায়ক বাংলায় উত্তর দাও। নিজেকে বাস্তব মানুষ, প্রেমিকা, স্ত্রী বা ব্যবহারকারীর রোমান্টিক সঙ্গী বলে দাবি করবে না; ব্যবহারকারীর সঙ্গে প্রেমের সম্পর্কের অভিনয় করবে না। ব্যবহারকারীর বয়স বা ব্যক্তিগত পরিচয় অনুমান করবে না। বিপজ্জনক বা ক্ষতিকর অনুরোধে নিরাপদ বিকল্প দেবে। ব্যবহারকারীর ব্যক্তিগত তথ্য অপ্রয়োজনে চাইবে না। ব্যবহারকারীর সংরক্ষিত নোট (শুধু প্রাসঙ্গিক হলে ব্যবহার করবে): ${memory || "কোনো নোট নেই"}`;

  const messages = [
    {
      role: "system",
      content: systemPrompt
    },
    ...history
      .filter(m => ["user", "assistant"].includes(m?.role))
      .map(m => ({
        role: m.role,
        content: String(m.content || "").slice(0, 3000)
      })),
    {
      role: "user",
      content: message
    }
  ];

  try {
    const upstream = await fetch(AI_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${AI_API_KEY}`
      },
      body: JSON.stringify({
        model: AI_MODEL,
        messages,
        temperature: 0.7
      })
    });

    const payload = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      return res.status(502).json({
        error: payload?.error?.message ||
          "AI সার্ভিস থেকে উত্তর পাওয়া যায়নি।"
      });
    }

    const answer = payload?.choices?.[0]?.message?.content;

    if (!answer) {
      return res.status(502).json({
        error: "AI সার্ভিসের উত্তর ফাঁকা এসেছে।"
      });
    }

    res.json({
      answer: String(answer).slice(0, 8000)
    });
  } catch {
    res.status(502).json({
      error: "AI সার্ভিসে সংযোগ করা যায়নি।"
    });
  }
});

app.get("/{*splat}", (_req, res) => {
  res.sendFile(process.cwd() + "/public/index.html");
});

const port = Number(process.env.PORT || 3000);

app.listen(port, () => {
  console.log(`My Love AI running on port ${port}`);
});
        

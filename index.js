import express from "express";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 8080;
const API_KEY = process.env.WEATHERAI_API_KEY;
const WEATHERAI_BASE = "https://api.weather-ai.co/v1";


const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
app.use(cors({ origin: CLIENT_ORIGIN }));

if (!API_KEY) {
  console.warn(
    "[warn] WEATHERAI_API_KEY is not set. Requests will fail with 401 until you add it to your .env file."
  );
}


app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", keyConfigured: Boolean(API_KEY) });
});


app.get("/api/weather", async (req, res) => {
  const { lat, lon, days = "7" } = req.query;

  if (!lat || !lon) {
    return res
      .status(400)
      .json({ error: "Missing required query params: lat and lon." });
  }

  const url = new URL(`${WEATHERAI_BASE}/weather`);
  url.searchParams.set("lat", lat);
  url.searchParams.set("lon", lon);
  url.searchParams.set("days", days);
  url.searchParams.set("ai", "true"); 
  url.searchParams.set("units", "metric");

  try {
    const apiRes = await fetch(url, {
      headers: { Authorization: `Bearer ${API_KEY}` },
    });

    const body = await apiRes.json();

    if (!apiRes.ok) {
      return res
        .status(apiRes.status)
        .json({ error: body?.error || "WeatherAI request failed", details: body });
    }

    res.json(body);
  } catch (err) {
    console.error("[error] weather request failed:", err);
    res.status(502).json({ error: "Could not reach the weather service." });
  }
});

app.listen(PORT, () => {
  console.log(`WeatherAI proxy listening on http://localhost:${PORT}`);
});
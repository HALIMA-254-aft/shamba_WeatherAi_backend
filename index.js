
// Weather proxy — now backed by Open-Meteo (free, no API key, no signup).
// The frontend still talks only to this server; the server fetches Open-Meteo
// and adapts its response into the clean shape the app expects.

import express from "express";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 8080;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const OPEN_METEO = "https://api.open-meteo.com/v1/forecast";

app.use(cors({ origin: CLIENT_ORIGIN }));

// WMO weather codes -> readable text
const WEATHER_CODES = {
  0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast",
  45: "Fog", 48: "Rime fog", 51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle",
  56: "Freezing drizzle", 57: "Freezing drizzle", 61: "Light rain", 63: "Rain", 65: "Heavy rain",
  66: "Freezing rain", 67: "Freezing rain", 71: "Light snow", 73: "Snow", 75: "Heavy snow",
  77: "Snow grains", 80: "Light showers", 81: "Showers", 82: "Violent showers",
  85: "Snow showers", 86: "Snow showers", 95: "Thunderstorm",
  96: "Thunderstorm with hail", 99: "Thunderstorm with hail",
};
const codeText = (code) => WEATHER_CODES[code] ?? "—";

app.get("/api/health", (_req, res) => res.json({ status: "ok", source: "open-meteo" }));

app.get("/api/weather", async (req, res) => {
  const { lat, lon, days = "7" } = req.query;
  if (!lat || !lon) {
    return res.status(400).json({ error: "Missing required query params: lat and lon." });
  }

  const url = new URL(OPEN_METEO);
  url.searchParams.set("latitude", lat);
  url.searchParams.set("longitude", lon);
  url.searchParams.set("forecast_days", days);
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("current", "temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code");
  url.searchParams.set(
    "daily",
    "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max"
  );

  try {
    const apiRes = await fetch(url);
    const body = await apiRes.json();
    if (!apiRes.ok || body.error) {
      return res.status(apiRes.status || 502).json({ error: body.reason || "Weather request failed" });
    }

    const c = body.current ?? {};
    const d = body.daily ?? {};
    const times = d.time ?? [];

    const daily = times.map((date, i) => ({
      date,
      tempMax: d.temperature_2m_max?.[i] ?? null,
      tempMin: d.temperature_2m_min?.[i] ?? null,
      condition: codeText(d.weather_code?.[i]),
      precipMm: d.precipitation_sum?.[i] ?? null,
      precipChance: d.precipitation_probability_max?.[i] ?? null,
      windSpeed: d.wind_speed_10m_max?.[i] ?? null,
    }));

    const current = {
      temp: c.temperature_2m ?? null,
      condition: codeText(c.weather_code),
      humidity: c.relative_humidity_2m ?? null,
      windSpeed: c.wind_speed_10m ?? null,
    };

    res.json({ source: "Open-Meteo", current, daily, aiSummary: buildSummary(current, daily) });
  } catch (err) {
    console.error("[error] weather request failed:", err);
    res.status(502).json({ error: "Could not reach the weather service." });
  }
});

function buildSummary(current, daily) {
  if (current.temp == null || !daily.length) return null;
  const today = daily[0];
  const rainyDays = daily.filter((d) => (d.precipMm ?? 0) >= 1).length;
  let s = `Right now it's about ${Math.round(current.temp)}°C and ${String(current.condition).toLowerCase()}. `;
  if (today.tempMax != null) s += `Today reaches around ${Math.round(today.tempMax)}°C. `;
  if (rainyDays === 0) s += "The week ahead looks mostly dry.";
  else if (rainyDays <= 2) s += `Expect rain on ${rainyDays} of the next ${daily.length} days.`;
  else s += `It's a wet stretch — rain on ${rainyDays} of the next ${daily.length} days.`;
  return s;
}

app.listen(PORT, () => console.log(`Weather proxy (Open-Meteo) on http://localhost:${PORT}`));

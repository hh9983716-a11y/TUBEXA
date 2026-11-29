export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const query = String(req.query?.q || "").trim().slice(0, 100);
  if (!query) return res.status(400).json({ error: "Enter a search term." });

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: "YouTube search is not configured yet. Add YOUTUBE_API_KEY to the Vercel project environment variables."
    });
  }

  try {
    const params = new URLSearchParams({
      part: "snippet",
      type: "video",
      maxResults: "12",
      order: "viewCount",
      q: query,
      safeSearch: "strict",
      key: apiKey
    });
    const response = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`);
    const payload = await response.json();

    if (!response.ok) {
      const message = payload?.error?.message || "YouTube search failed.";
      return res.status(response.status === 403 ? 502 : response.status).json({ error: message });
    }

    const items = (payload.items || []).map((item) => ({
      videoId: item.id?.videoId,
      title: item.snippet?.title || "Untitled video",
      channelTitle: item.snippet?.channelTitle || "YouTube channel",
      channelId: item.snippet?.channelId || "",
      description: item.snippet?.description || "",
      thumbnail: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || "",
      publishedAt: item.snippet?.publishedAt || ""
    })).filter((item) => item.videoId);

    return res.status(200).json({ items });
  } catch (error) {
    console.error("YouTube search error:", error);
    return res.status(500).json({ error: "Could not reach YouTube right now. Please try again." });
  }
}

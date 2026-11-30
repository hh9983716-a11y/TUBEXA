import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type Video = {
  id: string; title: string; category: string; owner_id: string;
  storage_path: string; content_type: string | null; file_size: number | null; created_at: string; is_short?: boolean;
};

type SavedYouTubeVideo = { id: string; video_id: string; title: string; channel_title: string; thumbnail: string | null; youtube_url: string; created_at: string; };

type Props = {
  page: "shorts" | "subscriptions" | "explore" | "library";
  user: any;
  videos: Video[];
  videoUrls: Record<string, string>;
  savedVideoIds: string[];
  savedYouTubeVideos: SavedYouTubeVideo[];
  onSaveYouTube: (item: { videoId: string; title: string; channelTitle?: string; thumbnail?: string }) => void;
  onWatchYouTube: (video: SavedYouTubeVideo) => void;
  onLogin: () => void;
  onWatch: (video: Video) => void;
  onOpenVideo: (video: Video) => void;
  onChannel: (ownerId: string) => void;
};

export default function YouTubePages({ page, user, videos, videoUrls, savedVideoIds, savedYouTubeVideos, onSaveYouTube, onWatchYouTube, onLogin, onWatch, onOpenVideo, onChannel }: Props) {
  const [subscribedVideos, setSubscribedVideos] = useState<Video[]>([]);
  const [subscribedUrls, setSubscribedUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [category, setCategory] = useState("All");
  const [watchingVideo, setWatchingVideo] = useState<Video | null>(null);
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [actionMessage, setActionMessage] = useState("");
  const [youtubeShorts, setYoutubeShorts] = useState<Array<{videoId:string;title:string;channelTitle:string;thumbnail:string}>>([]);
  const [shortsLoading, setShortsLoading] = useState(false);
  const [shortsError, setShortsError] = useState("");

  useEffect(() => {
    if (page !== "shorts") return;
    let active = true;
    async function loadYouTubeShorts() {
      setShortsLoading(true);
      setShortsError("");
      try {
        const response = await fetch("/api/youtube-search?q=shorts");
        const payload = await response.json();
        if (!response.ok) throw new Error(payload?.error || "Shorts are temporarily unavailable.");
        if (active) setYoutubeShorts((payload.items ?? []).filter((item: any) => !!item.videoId));
      } catch (error) {
        if (active) setShortsError(error instanceof Error ? error.message : "Could not load Shorts.");
      } finally {
        if (active) setShortsLoading(false);
      }
    }
    void loadYouTubeShorts();
    return () => { active = false; };
  }, [page]);

  useEffect(() => {
    let active = true;
    async function loadActions() {
      if (!user) { setLikedIds([]); setSavedIds([]); return; }
      const [likes, saves] = await Promise.all([
        supabase.from("video_likes").select("video_id").eq("user_id", user.id),
        supabase.from("video_saves").select("video_id").eq("user_id", user.id),
      ]);
      if (!active) return;
      if (!likes.error) setLikedIds((likes.data ?? []).map((item: { video_id: string }) => item.video_id));
      if (!saves.error) setSavedIds((saves.data ?? []).map((item: { video_id: string }) => item.video_id));
    }
    void loadActions();
    return () => { active = false; };
  }, [user]);

  async function toggleLike(video: Video) {
    if (!user) { onLogin(); return; }
    const alreadyLiked = likedIds.includes(video.id);
    const result = alreadyLiked
      ? await supabase.from("video_likes").delete().eq("video_id", video.id).eq("user_id", user.id)
      : await supabase.from("video_likes").insert({ video_id: video.id, user_id: user.id });
    if (result.error) { setActionMessage("Like update failed: " + result.error.message); return; }
    setLikedIds(current => alreadyLiked ? current.filter(id => id !== video.id) : [...current, video.id]);
    setActionMessage(alreadyLiked ? "Like removed." : "Video liked.");
  }

  async function toggleSave(video: Video) {
    if (!user) { onLogin(); return; }
    const alreadySaved = savedIds.includes(video.id);
    const result = alreadySaved
      ? await supabase.from("video_saves").delete().eq("video_id", video.id).eq("user_id", user.id)
      : await supabase.from("video_saves").insert({ video_id: video.id, user_id: user.id });
    if (result.error) { setActionMessage("Save update failed: " + result.error.message); return; }
    setSavedIds(current => alreadySaved ? current.filter(id => id !== video.id) : [...current, video.id]);
    setActionMessage(alreadySaved ? "Removed from Library." : "Saved to Library.");
  }

  useEffect(() => {
    let active = true;
    async function loadSubscriptions() {
      if (page !== "subscriptions") return;
      if (!user) { setSubscribedVideos([]); return; }
      setLoading(true);
      const { data: channels, error } = await supabase.from("subscribers").select("channel_id").eq("subscriber_id", user.id);
      if (!active) return;
      if (error) { setSubscribedVideos([]); setLoading(false); return; }
      const ids = (channels ?? []).map((item: { channel_id: string }) => item.channel_id);
      if (!ids.length) { setSubscribedVideos([]); setLoading(false); return; }
      const { data, error: videosError } = await supabase.from("videos")
        .select("id,title,category,owner_id,storage_path,content_type,file_size,created_at")
        .in("owner_id", ids).order("created_at", { ascending: false }).limit(100);
      if (!active) return;
      if (videosError) { setSubscribedVideos([]); setLoading(false); return; }
      const list = (data ?? []) as Video[];
      setSubscribedVideos(list);
      const pairs = await Promise.all(list.map(async video => {
        const { data: signed } = await supabase.storage.from("Videos").createSignedUrl(video.storage_path, 3600);
        return signed?.signedUrl ? [video.id, signed.signedUrl] as const : null;
      }));
      if (active) setSubscribedUrls(Object.fromEntries(pairs.filter((x): x is readonly [string, string] => !!x)));
      if (active) setLoading(false);
    }
    void loadSubscriptions();
    return () => { active = false; };
  }, [page, user]);

  const shortVideos = videos.filter(video => video.is_short === true);
  const heading = page === "shorts" ? "Shorts" : page === "subscriptions" ? "Subscriptions" : page === "explore" ? "Explore" : "Library";
  const list = page === "subscriptions" ? subscribedVideos : page === "library" ? videos.filter(video => savedIds.includes(video.id)) : videos;
  const urls = page === "subscriptions" ? subscribedUrls : videoUrls;

  return (
    <main className="section" style={{ paddingTop: 30 }}>
      <div className="tag">TUBEXA VIDEO EXPERIENCE</div>
      <h1 style={{ fontSize: 42 }}>{heading}</h1>
      {actionMessage && <div className="notice" role="status">{actionMessage}</div>}
      {page === "shorts" ? (
        <>
          <p className="sub">مختصر ویڈیوز دیکھیں۔ ہر ویڈیو کو عمودی اسکرول کے ساتھ دیکھ سکتے ہیں۔</p>
          {shortVideos.length === 0 ? <div className="notice">ابھی TUBEXA پر کوئی Short اپلوڈ نہیں ہوئی۔ Upload Video میں "Upload as a Short" منتخب کریں۔</div> : (
            <div className="shorts-feed">
              {shortVideos.map(video => <article className="short-card" key={video.id}>
                {urls[video.id] ? <video src={urls[video.id]} controls playsInline preload="metadata" onPlay={() => onWatch(video)} onError={() => onOpenVideo(video)} /> : <div className="short-placeholder">Video preview unavailable</div>}
                <div className="short-caption"><strong>{video.title}</strong><span>{video.category}</span><div className="short-actions"><button className="profile-link" onClick={() => onOpenVideo(video)}>Watch & Comments</button><button className="profile-link" onClick={() => void toggleLike(video)}>{likedIds.includes(video.id) ? "♥ Liked" : "♡ Like"}</button><button className="profile-link" onClick={() => void toggleSave(video)}>{savedIds.includes(video.id) || savedVideoIds.includes(video.id) ? "✓ Saved" : "＋ Save"}</button><button className="profile-link" onClick={() => onChannel(video.owner_id)}>Creator channel</button></div></div>
              </article>)}
            </div>
          )}
          <h2 className="section-title" style={{marginTop:28}}>YouTube Shorts</h2>
          {shortsLoading ? <p className="muted">YouTube Shorts لوڈ ہو رہی ہیں...</p> : null}
          {shortsError && <div className="notice">{shortsError}</div>}
          {youtubeShorts.length > 0 && <div className="shorts-feed">
            {youtubeShorts.map(item => <article className="short-card" key={item.videoId}>
              <iframe src={`https://www.youtube-nocookie.com/embed/${item.videoId}?playsinline=1&rel=0`} title={item.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen style={{width:"100%",height:"100%",border:0,background:"#000"}} />
              <div className="short-caption"><strong>{item.title}</strong><span>{item.channelTitle}</span><div className="short-actions"><button className="profile-link" onClick={() => onSaveYouTube(item)}>{savedYouTubeVideos.some(saved => saved.video_id === item.videoId) ? "✓ Saved in Library" : "＋ Save to Library"}</button><a className="profile-link" href={`https://www.youtube.com/shorts/${item.videoId}`} target="_blank" rel="noreferrer">Open on YouTube</a></div></div>
            </article>)}
          </div>}
          {!shortsLoading && !shortsError && youtubeShorts.length === 0 && videos.length === 0 && <div className="notice">فی الحال کوئی Short دستیاب نہیں۔ بعد میں دوبارہ کوشش کریں۔</div>}
        </>
      ) : page === "subscriptions" ? (
        !user ? <div className="notice">اپنے subscribed channels کی ویڈیوز دیکھنے کے لیے لاگ اِن کریں۔ <button className="profile-link" onClick={onLogin}>Login</button></div>
        : loading ? <p className="muted">Loading subscribed channels…</p>
        : list.length === 0 ? <div className="notice">آپ نے ابھی کسی چینل کو subscribe نہیں کیا، یا ان چینلز نے ویڈیوز اپلوڈ نہیں کیں۔</div>
        : <div className="grid">{list.map(video => <article className="card" key={video.id}>
          {urls[video.id] ? <video className="video-preview" src={urls[video.id]} controls playsInline onPlay={() => onWatch(video)} onError={() => onOpenVideo(video)} /> : <div className="thumb">▶</div>}
          <div className="card-info"><h3>{video.title}</h3><div className="muted">{video.category} · {new Date(video.created_at).toLocaleDateString()}</div><div className="short-actions"><button className="primary" onClick={() => onOpenVideo(video)}>Watch</button><button className="profile-link" onClick={() => void toggleLike(video)}>{likedIds.includes(video.id) ? "♥ Liked" : "♡ Like"}</button><button className="profile-link" onClick={() => void toggleSave(video)}>{savedIds.includes(video.id) || savedVideoIds.includes(video.id) ? "✓ Saved" : "＋ Save"}</button><button className="profile-link" onClick={() => onChannel(video.owner_id)}>View channel</button></div></div>
        </article>)}</div>
      ) : page === "explore" ? (
        <>
          <p className="sub">اپنی پسند کی کیٹیگری منتخب کریں اور TUBEXA پر دستیاب ویڈیوز دریافت کریں۔</p>
          <div className="categories">{["All", "Gaming", "Music", "Sports", "Kids", "Education", "Entertainment"].map(item => <button key={item} className={`chip ${category === item ? "active" : ""}`} onClick={() => setCategory(item)}>{item}</button>)}</div>
          <div className="grid">{videos.filter(video => category === "All" || video.category === category).map(video => <article className="card" key={video.id}>
            {videoUrls[video.id] ? <video className="video-preview" src={videoUrls[video.id]} controls playsInline onPlay={() => onWatch(video)} onError={() => onOpenVideo(video)} /> : <div className="thumb">▶</div>}
            <div className="card-info"><h3>{video.title}</h3><div className="muted">{video.category}</div><div className="short-actions"><button className="primary" onClick={() => onOpenVideo(video)}>Watch</button><button className="profile-link" onClick={() => void toggleLike(video)}>{likedIds.includes(video.id) ? "♥ Liked" : "♡ Like"}</button><button className="profile-link" onClick={() => void toggleSave(video)}>{savedIds.includes(video.id) || savedVideoIds.includes(video.id) ? "✓ Saved" : "＋ Save"}</button><button className="profile-link" onClick={() => onChannel(video.owner_id)}>View channel</button></div></div>
          </article>)}</div>
        </>
      ) : (
        !user ? <div className="notice">Watch Later اور محفوظ ویڈیوز دیکھنے کے لیے لاگ اِن کریں۔ <button className="profile-link" onClick={onLogin}>Login</button></div>
        : list.length === 0 && savedYouTubeVideos.length === 0 ? <div className="notice">آپ کی Library ابھی خالی ہے۔ ویڈیو پر Save دبانے سے وہ یہاں نظر آئے گی۔</div>
        : <div className="grid">{list.map(video => <article className="card" key={video.id}>
          {urls[video.id] ? <video className="video-preview" src={urls[video.id]} controls playsInline onPlay={() => onWatch(video)} onError={() => onOpenVideo(video)} /> : <div className="thumb">▶</div>}
          <div className="card-info"><h3>{video.title}</h3><div className="muted">Watch Later · {video.category}</div><button className="primary" onClick={() => onOpenVideo(video)}>Watch</button><button className="profile-link" onClick={() => void toggleSave(video)}>Remove from Library</button></div>
        </article>)}</div>
      )}
      {page === "library" && savedYouTubeVideos.length > 0 && (
        <section style={{ marginTop: 30 }}>
          <h2 className="section-title">Saved YouTube Videos</h2>
          <div className="grid">
            {savedYouTubeVideos.map(video => <article className="card" key={video.id}>
              {video.thumbnail && <img src={video.thumbnail} alt="" style={{width:"100%",aspectRatio:"16 / 9",objectFit:"cover"}} />}
              <div className="card-info"><h3>{video.title}</h3><div className="muted">{video.channel_title || "YouTube"}</div>
                <div className="short-actions"><button className="primary" onClick={() => onWatchYouTube(video)}>Watch in TUBEXA</button><a className="profile-link" href={video.youtube_url} target="_blank" rel="noreferrer">Open on YouTube</a><button className="profile-link" onClick={() => onSaveYouTube({videoId:video.video_id,title:video.title,channelTitle:video.channel_title,thumbnail:video.thumbnail || ""})}>Remove from Library</button></div>
              </div>
            </article>)}
          </div>
        </section>
      )}
      {watchingVideo && (
        <div className="watch-overlay" role="dialog" aria-modal="true" aria-label="Video player" onClick={() => setWatchingVideo(null)}>
          <section className="watch-panel" onClick={event => event.stopPropagation()}>
            <div className="watch-header"><strong>{watchingVideo.title}</strong><button className="profile-link" onClick={() => setWatchingVideo(null)}>✕ Close</button></div>
            {(urls[watchingVideo.id] || videoUrls[watchingVideo.id]) ? (
              <video className="watch-player" src={urls[watchingVideo.id] || videoUrls[watchingVideo.id]} controls autoPlay playsInline onPlay={() => onWatch(watchingVideo)} onError={() => onOpenVideo(watchingVideo)} />
            ) : <div className="notice">Video preview is not available right now.</div>}
            <div className="watch-actions">
              <button className="profile-link" onClick={() => void toggleLike(watchingVideo)}>{likedIds.includes(watchingVideo.id) ? "♥ Liked" : "♡ Like"}</button>
              <button className="profile-link" onClick={() => void toggleSave(watchingVideo)}>{savedIds.includes(watchingVideo.id) ? "✓ Saved" : "＋ Save to Library"}</button>
              <button className="profile-link" onClick={() => { setWatchingVideo(null); onChannel(watchingVideo.owner_id); }}>Open channel</button>
            </div>
          </section>
        </div>
      )}
      <style>{`
        .short-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
        .watch-overlay{position:fixed;inset:0;z-index:1000;background:#000d;display:grid;place-items:center;padding:16px}
        .watch-panel{width:min(100%,1000px);max-height:94dvh;overflow:auto;background:#111;color:#fff;border:1px solid #39343d;border-radius:16px;padding:14px}
        .watch-header,.watch-actions{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}
        .watch-player{width:100%;max-height:72dvh;background:#000;object-fit:contain}

        .shorts-feed{display:grid;grid-template-columns:minmax(260px,430px);justify-content:center;gap:18px}
        .short-card{height:min(78vh,760px);min-height:480px;position:relative;background:#050505;border:1px solid #34313a;border-radius:18px;overflow:hidden;scroll-snap-align:start}
        .shorts-feed{scroll-snap-type:y mandatory}
        .short-card video{width:100%;height:100%;object-fit:contain;background:#050505}
        .short-placeholder{height:100%;display:grid;place-items:center;color:#aaa}
        .short-caption{position:absolute;left:14px;right:14px;bottom:18px;display:flex;align-items:flex-start;flex-direction:column;gap:7px;padding:14px;background:linear-gradient(transparent,#000d);text-shadow:0 1px 4px #000}
        .short-caption span{font-size:12px;color:#ddd}
        @media(max-width:600px){.shorts-feed{grid-template-columns:1fr}.short-card{height:calc(100dvh - 170px);min-height:420px;border-radius:12px}}
      `}</style>
    </main>
  );
}

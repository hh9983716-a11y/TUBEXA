import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type Video = {
  id: string; title: string; category: string; owner_id: string;
  storage_path: string; content_type: string | null; file_size: number | null; created_at: string; is_short: boolean;
};

type Props = {
  page: "shorts" | "subscriptions" | "explore" | "library" | "history" | "notifications";
  user: any;
  videos: Video[];
  videoUrls: Record<string, string>;
  savedVideoIds: string[];
  onLogin: () => void;
  onWatch: (video: Video) => void;
  onChannel: (ownerId: string) => void;
};

export default function YouTubePages({ page, user, videos, videoUrls, savedVideoIds, onLogin, onWatch, onChannel }: Props) {
  const [subscribedVideos, setSubscribedVideos] = useState<Video[]>([]);
  const [subscribedUrls, setSubscribedUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [category, setCategory] = useState("All");
  const [watchingVideo, setWatchingVideo] = useState<Video | null>(null);
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [actionMessage, setActionMessage] = useState("");
  const [historyRows, setHistoryRows] = useState<Array<{id: string; video_id: string; created_at: string}>>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [notificationRows, setNotificationRows] = useState<Array<{id: string; video_id: string | null; actor_id: string | null; message: string; is_read: boolean; created_at: string}>>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);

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

  useEffect(() => {
    let active = true;
    async function loadHistory() {
      if (page !== "history") return;
      if (!user) { setHistoryRows([]); return; }
      setHistoryLoading(true);
      const { data, error } = await supabase.from("watch_history")
        .select("id,video_id,created_at")
        .eq("viewer_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100);
      if (!active) return;
      if (error) setActionMessage("Watch history could not be loaded: " + error.message);
      else setHistoryRows((data ?? []) as Array<{id: string; video_id: string; created_at: string}>);
      setHistoryLoading(false);
    }
    void loadHistory();
    return () => { active = false; };
  }, [page, user]);

  useEffect(() => {
    let active = true;
    async function loadNotifications() {
      if (page !== "notifications") return;
      if (!user) { setNotificationRows([]); return; }
      setNotificationsLoading(true);
      const { data, error } = await supabase.from("notifications")
        .select("id,video_id,actor_id,message,is_read,created_at")
        .eq("recipient_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100);
      if (!active) return;
      if (error) setActionMessage("Notifications could not be loaded: " + error.message);
      else setNotificationRows((data ?? []) as Array<{id: string; video_id: string | null; actor_id: string | null; message: string; is_read: boolean; created_at: string}>);
      setNotificationsLoading(false);
    }
    void loadNotifications();
    return () => { active = false; };
  }, [page, user]);

  async function markNotificationRead(id: string) {
    if (!user) return;
    const { error } = await supabase.from("notifications").update({ is_read: true })
      .eq("id", id).eq("recipient_id", user.id);
    if (error) { setActionMessage("Could not update notification: " + error.message); return; }
    setNotificationRows(current => current.map(item => item.id === id ? { ...item, is_read: true } : item));
  }

  const heading = page === "shorts" ? "Shorts" : page === "subscriptions" ? "Subscriptions" : page === "explore" ? "Explore" : page === "history" ? "History" : page === "notifications" ? "Notifications" : "Library";
  const list = page === "subscriptions" ? subscribedVideos : page === "library" ? videos.filter(video => savedIds.includes(video.id)) : page === "shorts" ? videos.filter(video => video.is_short) : page === "history" ? historyRows.map(row => videos.find(video => video.id === row.video_id)).filter((video): video is Video => !!video) : videos;
  const urls = page === "subscriptions" ? subscribedUrls : videoUrls;

  return (
    <main className="section" style={{ paddingTop: 30 }}>
      <div className="tag">TUBEXA VIDEO EXPERIENCE</div>
      <h1 style={{ fontSize: 42 }}>{heading}</h1>
      {actionMessage && <div className="notice" role="status">{actionMessage}</div>}
      {page === "shorts" ? (
        <>
          <p className="sub">مختصر ویڈیوز دیکھیں۔ ہر ویڈیو کو عمودی اسکرول کے ساتھ دیکھ سکتے ہیں۔</p>
          {list.length === 0 ? <div className="notice">ابھی کوئی Short موجود نہیں۔ ویڈیو اپلوڈ کرتے وقت “Upload as a Short” منتخب کریں۔</div> : (
            <div className="shorts-feed">
              {list.map(video => <article className="short-card" key={video.id}>
                {urls[video.id] ? <video src={urls[video.id]} controls playsInline preload="metadata" /> : <div className="short-placeholder">Video preview unavailable</div>}
                <div className="short-caption"><strong>{video.title}</strong><span>{video.category}</span><div className="short-actions"><button className="profile-link" onClick={() => setWatchingVideo(video)}>Open video</button><button className="profile-link" onClick={() => void toggleLike(video)}>{likedIds.includes(video.id) ? "♥ Liked" : "♡ Like"}</button><button className="profile-link" onClick={() => void toggleSave(video)}>{savedIds.includes(video.id) || savedVideoIds.includes(video.id) ? "✓ Saved" : "＋ Save"}</button><button className="profile-link" onClick={() => onChannel(video.owner_id)}>Creator channel</button></div></div>
              </article>)}
            </div>
          )}
        </>
      ) : page === "subscriptions" ? (
        !user ? <div className="notice">اپنے subscribed channels کی ویڈیوز دیکھنے کے لیے لاگ اِن کریں۔ <button className="profile-link" onClick={onLogin}>Login</button></div>
        : loading ? <p className="muted">Loading subscribed channels…</p>
        : list.length === 0 ? <div className="notice">آپ نے ابھی کسی چینل کو subscribe نہیں کیا، یا ان چینلز نے ویڈیوز اپلوڈ نہیں کیں۔</div>
        : <div className="grid">{list.map(video => <article className="card" key={video.id}>
          {urls[video.id] ? <video className="video-preview" src={urls[video.id]} controls playsInline /> : <div className="thumb">▶</div>}
          <div className="card-info"><h3>{video.title}</h3><div className="muted">{video.category} · {new Date(video.created_at).toLocaleDateString()}</div><div className="short-actions"><button className="primary" onClick={() => setWatchingVideo(video)}>Watch</button><button className="profile-link" onClick={() => void toggleLike(video)}>{likedIds.includes(video.id) ? "♥ Liked" : "♡ Like"}</button><button className="profile-link" onClick={() => void toggleSave(video)}>{savedIds.includes(video.id) || savedVideoIds.includes(video.id) ? "✓ Saved" : "＋ Save"}</button><button className="profile-link" onClick={() => onChannel(video.owner_id)}>View channel</button></div></div>
        </article>)}</div>
      ) : page === "explore" ? (
        <>
          <p className="sub">اپنی پسند کی کیٹیگری منتخب کریں اور TUBEXA پر دستیاب ویڈیوز دریافت کریں۔</p>
          <div className="categories">{["All", "Gaming", "Music", "Sports", "Kids", "Education", "Entertainment"].map(item => <button key={item} className={`chip ${category === item ? "active" : ""}`} onClick={() => setCategory(item)}>{item}</button>)}</div>
          <div className="grid">{videos.filter(video => category === "All" || video.category === category).map(video => <article className="card" key={video.id}>
            {videoUrls[video.id] ? <video className="video-preview" src={videoUrls[video.id]} controls playsInline /> : <div className="thumb">▶</div>}
            <div className="card-info"><h3>{video.title}</h3><div className="muted">{video.category}</div><div className="short-actions"><button className="primary" onClick={() => setWatchingVideo(video)}>Watch</button><button className="profile-link" onClick={() => void toggleLike(video)}>{likedIds.includes(video.id) ? "♥ Liked" : "♡ Like"}</button><button className="profile-link" onClick={() => void toggleSave(video)}>{savedIds.includes(video.id) || savedVideoIds.includes(video.id) ? "✓ Saved" : "＋ Save"}</button><button className="profile-link" onClick={() => onChannel(video.owner_id)}>View channel</button></div></div>
          </article>)}</div>
        </>
      ) : page === "history" ? (
        !user ? <div className="notice">اپنی Watch History دیکھنے کے لیے لاگ اِن کریں۔ <button className="profile-link" onClick={onLogin}>Login</button></div>
        : historyLoading ? <p className="muted">Loading watch history…</p>
        : list.length === 0 ? <div className="notice">آپ کی Watch History ابھی خالی ہے۔ TUBEXA پر ویڈیوز دیکھنے کے بعد وہ یہاں نظر آئیں گی۔</div>
        : <div className="grid">{historyRows.map(row => {
          const video = videos.find(item => item.id === row.video_id);
          if (!video) return null;
          return <article className="card" key={row.id}>
            {(videoUrls[video.id]) ? <video className="video-preview" src={videoUrls[video.id]} controls playsInline preload="metadata" /> : <div className="thumb">▶</div>}
            <div className="card-info"><h3>{video.title}</h3><div className="muted">Watched {new Date(row.created_at).toLocaleString()}</div><div className="short-actions"><button className="primary" onClick={() => setWatchingVideo(video)}>Watch again</button><button className="profile-link" onClick={() => onChannel(video.owner_id)}>Open channel</button></div></div>
          </article>;
        })}</div>
      ) : page === "notifications" ? (
        !user ? <div className="notice">اپنی Notifications دیکھنے کے لیے لاگ اِن کریں۔ <button className="profile-link" onClick={onLogin}>Login</button></div>
        : notificationsLoading ? <p className="muted">Loading notifications…</p>
        : notificationRows.length === 0 ? <div className="notice">ابھی کوئی نئی notification نہیں ہے۔ جب آپ کے subscribed channels نئی ویڈیوز اپلوڈ کریں گے تو وہ یہاں نظر آئیں گی۔</div>
        : <div style={{ display: "grid", gap: 10 }}>{notificationRows.map(item => {
          const video = item.video_id ? videos.find(entry => entry.id === item.video_id) : undefined;
          return <article className="card" key={item.id} style={{ padding: 14, borderColor: item.is_read ? "#292832" : "#704052", background: item.is_read ? "#15151b" : "#21151d" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
              <div><strong>{item.message}</strong><div className="muted" style={{ marginTop: 7 }}>{new Date(item.created_at).toLocaleString()}</div></div>
              {!item.is_read && <span className="muted">New</span>}
            </div>
            <div className="short-actions">
              {video && <button className="primary" onClick={() => { setWatchingVideo(video); void markNotificationRead(item.id); }}>Watch video</button>}
              {item.actor_id && <button className="profile-link" onClick={() => { onChannel(item.actor_id!); void markNotificationRead(item.id); }}>Open channel</button>}
              {!item.is_read && <button className="profile-link" onClick={() => void markNotificationRead(item.id)}>Mark as read</button>}
            </div>
          </article>;
        })}</div>
      ) : (
        !user ? <div className="notice">Watch Later اور محفوظ ویڈیوز دیکھنے کے لیے لاگ اِن کریں۔ <button className="profile-link" onClick={onLogin}>Login</button></div>
        : list.length === 0 ? <div className="notice">آپ کی Library ابھی خالی ہے۔ ویڈیو پر Save دبانے سے وہ یہاں نظر آئے گی۔</div>
        : <div className="grid">{list.map(video => <article className="card" key={video.id}>
          {urls[video.id] ? <video className="video-preview" src={urls[video.id]} controls playsInline /> : <div className="thumb">▶</div>}
          <div className="card-info"><h3>{video.title}</h3><div className="muted">Watch Later · {video.category}</div><button className="primary" onClick={() => setWatchingVideo(video)}>Watch</button><button className="profile-link" onClick={() => void toggleSave(video)}>Remove from Library</button></div>
        </article>)}</div>
      )}
      {watchingVideo && (
        <div className="watch-overlay" role="dialog" aria-modal="true" aria-label="Video player" onClick={() => setWatchingVideo(null)}>
          <section className="watch-panel" onClick={event => event.stopPropagation()}>
            <div className="watch-header"><strong>{watchingVideo.title}</strong><button className="profile-link" onClick={() => setWatchingVideo(null)}>✕ Close</button></div>
            {(urls[watchingVideo.id] || videoUrls[watchingVideo.id]) ? (
              <video className="watch-player" src={urls[watchingVideo.id] || videoUrls[watchingVideo.id]} controls autoPlay playsInline />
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

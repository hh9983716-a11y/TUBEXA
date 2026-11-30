import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type Video = {
  id: string; title: string; category: string; owner_id: string;
  storage_path: string; content_type: string | null; file_size: number | null; created_at: string;
};

type Props = {
  page: "shorts" | "subscriptions" | "explore" | "library";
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

  const heading = page === "shorts" ? "Shorts" : page === "subscriptions" ? "Subscriptions" : page === "explore" ? "Explore" : "Library";
  const list = page === "subscriptions" ? subscribedVideos : page === "library" ? videos.filter(video => savedVideoIds.includes(video.id)) : videos;
  const urls = page === "subscriptions" ? subscribedUrls : videoUrls;

  return (
    <main className="section" style={{ paddingTop: 30 }}>
      <div className="tag">TUBEXA VIDEO EXPERIENCE</div>
      <h1 style={{ fontSize: 42 }}>{heading}</h1>
      {page === "shorts" ? (
        <>
          <p className="sub">مختصر ویڈیوز دیکھیں۔ ہر ویڈیو کو عمودی اسکرول کے ساتھ دیکھ سکتے ہیں۔</p>
          {videos.length === 0 ? <div className="notice">ابھی کوئی ویڈیو موجود نہیں۔ پہلے ویڈیو اپلوڈ کریں۔</div> : (
            <div className="shorts-feed">
              {videos.map(video => <article className="short-card" key={video.id}>
                {urls[video.id] ? <video src={urls[video.id]} controls playsInline preload="metadata" /> : <div className="short-placeholder">Video preview unavailable</div>}
                <div className="short-caption"><strong>{video.title}</strong><span>{video.category}</span><button className="profile-link" onClick={() => onChannel(video.owner_id)}>Creator channel</button></div>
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
          <div className="card-info"><h3>{video.title}</h3><div className="muted">{video.category} · {new Date(video.created_at).toLocaleDateString()}</div><button className="profile-link" onClick={() => onChannel(video.owner_id)}>View channel</button></div>
        </article>)}</div>
      ) : page === "explore" ? (
        <>
          <p className="sub">اپنی پسند کی کیٹیگری منتخب کریں اور TUBEXA پر دستیاب ویڈیوز دریافت کریں۔</p>
          <div className="categories">{["All", "Gaming", "Music", "Sports", "Kids", "Education", "Entertainment"].map(item => <button key={item} className={`chip ${category === item ? "active" : ""}`} onClick={() => setCategory(item)}>{item}</button>)}</div>
          <div className="grid">{videos.filter(video => category === "All" || video.category === category).map(video => <article className="card" key={video.id}>
            {videoUrls[video.id] ? <video className="video-preview" src={videoUrls[video.id]} controls playsInline /> : <div className="thumb">▶</div>}
            <div className="card-info"><h3>{video.title}</h3><div className="muted">{video.category}</div><button className="profile-link" onClick={() => onChannel(video.owner_id)}>View channel</button></div>
          </article>)}</div>
        </>
      ) : (
        !user ? <div className="notice">Watch Later اور محفوظ ویڈیوز دیکھنے کے لیے لاگ اِن کریں۔ <button className="profile-link" onClick={onLogin}>Login</button></div>
        : list.length === 0 ? <div className="notice">آپ کی Library ابھی خالی ہے۔ ویڈیو پر Save دبانے سے وہ یہاں نظر آئے گی۔</div>
        : <div className="grid">{list.map(video => <article className="card" key={video.id}>
          {urls[video.id] ? <video className="video-preview" src={urls[video.id]} controls playsInline /> : <div className="thumb">▶</div>}
          <div className="card-info"><h3>{video.title}</h3><div className="muted">Watch Later · {video.category}</div></div>
        </article>)}</div>
      )}
      <style>{`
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

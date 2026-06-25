/**
 * 用户中心 — 我的报告页面
 * 作为 iframe 嵌入 WordPress My Account「我的报告」Tab
 * URL 参数: ?email=xxx&token=xxx（HMAC 签名，由 WP 插件生成）
 */
import { useState, useEffect, useMemo } from "react";
import { trpc } from "@/lib/trpc";

// ─── OraSage 设计常量 ──────────────────────────
const GOLD        = "#D9A441";
const GOLD_DIM    = "rgba(217,164,65,0.85)";
const GOLD_FAINT  = "rgba(217,164,65,0.2)";
const GOLD_GHOST  = "rgba(217,164,65,0.08)";
const HEADING_CLR = "#2E295B";
const BODY_CLR    = "#3D3A5C";
const MUTED_CLR   = "#7B7488";
const BG_PAGE     = "#F7F4FA";
const CARD_BG     = "#FFFFFF";
const BORDER_CLR  = "rgba(217,164,65,0.15)";
const SERIF       = "'Noto Serif SC', serif";
const SANS        = "'Noto Sans SC', 'PingFang SC', sans-serif";

// ─── 方案标签 ──────────────────────────────────
const PLAN_LABELS: Record<string, string> = {
  basic:    "深度解读",
  advanced: "能量手串",
  premium:  "终极能量礼盒",
};

// ─── 解析 Markdown 章节 ──────────────────────
function parseMdSections(md: string): Array<{ title: string; content: string }> {
  const lines = md.split("\n");
  const out: Array<{ title: string; content: string }> = [];
  let t = "";
  let buf: string[] = [];
  for (const line of lines) {
    const m = line.match(/^###\s+(.+)$/);
    if (m) {
      if (t) out.push({ title: t, content: buf.join("\n").trim() });
      t = m[1].trim().replace(/[*#]/g, "");
      buf = [];
    } else {
      if (line.trim() === "---" || line.trim().startsWith("*注：")) continue;
      buf.push(line);
    }
  }
  if (t) out.push({ title: t, content: buf.join("\n").trim() });
  return out;
}

// ─── 简易 Markdown 渲染 ──────────────────────
function RenderMd({ text }: { text: string }) {
  const html = useMemo(() => {
    let h = text
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/^#### (.+)$/gm, '<h4 style="font-size:0.95rem;color:#2E295B;margin:1rem 0 0.4rem;font-family:\'Noto Serif SC\',serif">$1</h4>')
      .replace(/^### (.+)$/gm, '<h3 style="font-size:1rem;color:#2E295B;margin:1.25rem 0 0.5rem;font-family:\'Noto Serif SC\',serif;border-bottom:1px solid rgba(217,164,65,0.12);padding-bottom:0.35rem">$1</h3>')
      .replace(/^## (.+)$/gm, '<h2 style="font-size:1.1rem;color:#2E295B;margin:1.5rem 0 0.5rem;font-family:\'Noto Serif SC\',serif">$1</h2>')
      .replace(/\*\*(.+?)\*\*/g, '<strong style="color:#2E295B">$1</strong>')
      .replace(/`([^`]+)`/g, '<code style="background:rgba(217,164,65,0.08);padding:1px 5px;border-radius:3px;font-size:0.85em">$1</code>')
      .replace(/^- (.+)$/gm, '<li style="margin-bottom:0.2rem">$1</li>')
      .replace(/((?:<li[^>]*>.*<\/li>\n?)+)/g, '<ul style="padding-left:1.2rem;margin:0.5rem 0">$1</ul>')
      .replace(/\n{2,}/g, '</p><p style="margin-bottom:0.6rem;line-height:1.75">')
      .replace(/\n/g, '<br>');
    h = '<p style="margin-bottom:0.6rem;line-height:1.75;color:#3D3A5C;font-size:0.85rem">' + h + '</p>';
    return h;
  }, [text]);
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}

// ─── 报告卡片 ────────────────────────────────
function Card({ r, onClick }: { r: any; onClick: () => void }) {
  const d = r.created_at ? new Date(r.created_at).toLocaleDateString("zh-CN", { year:"numeric", month:"2-digit", day:"2-digit" }) : "";
  return (
    <div onClick={onClick} style={{ background:CARD_BG, border:`1px solid ${BORDER_CLR}`, borderRadius:14, padding:"1.1rem", cursor:"pointer", boxShadow:"0 2px 12px rgba(46,41,91,0.05)", transition:"box-shadow 0.2s, transform 0.15s" }}
      onMouseEnter={e => { e.currentTarget.style.boxShadow="0 6px 24px rgba(217,164,65,0.12)"; e.currentTarget.style.transform="translateY(-2px)"; }}
      onMouseLeave={e => { e.currentTarget.style.boxShadow="0 2px 12px rgba(46,41,91,0.05)"; e.currentTarget.style.transform=""; }}>
      <div style={{ display:"flex", justifyContent:"space-between", marginBottom:"0.5rem" }}>
        <span style={{ fontSize:"0.7rem", fontWeight:600, fontFamily:SANS, color:GOLD, background:GOLD_GHOST, padding:"2px 10px", borderRadius:999 }}>{PLAN_LABELS[r.plan_type] || r.plan_type}</span>
        <span style={{ fontSize:"0.65rem", color:MUTED_CLR }}>{d}</span>
      </div>
      {r.price && <p style={{ fontSize:"0.8rem", color:BODY_CLR, marginBottom:"0.5rem" }}>¥<strong style={{ color:GOLD }}>{r.price}</strong></p>}
      <p style={{ fontSize:"0.75rem", color:MUTED_CLR, lineHeight:1.6, display:"-webkit-box", WebkitLineClamp:3, WebkitBoxOrient:"vertical", overflow:"hidden", margin:0 }}>{r.excerpt || "暂无摘要"}</p>
      <div style={{ marginTop:"0.75rem", textAlign:"right" }}>
        <span style={{ fontSize:"0.7rem", color:GOLD, fontFamily:SERIF }}>查看报告 →</span>
      </div>
    </div>
  );
}

// ─── 报告详情（章节折叠） ──────────────────
function Detail({ report, onBack }: { report: any; onBack: () => void }) {
  const sections = useMemo(() => {
    if (report.sections?.length) return report.sections;
    if (report.report) return parseMdSections(report.report);
    return [];
  }, [report]);

  const [open, setOpen] = useState<Record<number,boolean>>(() => {
    const m: Record<number,boolean> = {};
    sections.forEach((_, i) => { m[i] = i === 0; });
    return m;
  });

  const toggle = (i: number) => setOpen(prev => ({ ...prev, [i]: !prev[i] }));

  return (
    <div>
      <button onClick={onBack} style={{ background:"none", border:"none", cursor:"pointer", display:"flex", alignItems:"center", gap:"0.4rem", fontFamily:SERIF, fontSize:"0.75rem", color:BODY_CLR, marginBottom:"1rem" }}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="15 18 9 12 15 6"/></svg> 返回列表
      </button>
      <div style={{ display:"flex", flexDirection:"column", gap:"0.6rem" }}>
        {sections.map((sec: any, i: number) => (
          <div key={i} style={{ background:CARD_BG, border:`1px solid ${open[i] ? "rgba(217,164,65,0.25)" : BORDER_CLR}`, borderRadius:12, overflow:"hidden", boxShadow:open[i]?"0 2px 16px rgba(46,41,91,0.08)":"0 1px 8px rgba(46,41,91,0.03)" }}>
            <button onClick={() => toggle(i)} style={{ width:"100%", textAlign:"left", padding:"0.75rem 1rem", background:open[i]?GOLD_GHOST:"transparent", border:"none", cursor:"pointer", display:"flex", justifyContent:"space-between", fontFamily:SERIF, fontSize:"0.85rem", fontWeight:600, color:HEADING_CLR }}>
              <span>{sec.title}</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={GOLD_DIM} strokeWidth="2" style={{ transform:open[i]?"rotate(180deg)":"", transition:"transform 0.2s" }}><polyline points="6 9 12 15 18 9"/></svg>
            </button>
            {open[i] && <div style={{ padding:"0 1rem 0.75rem", borderTop:`1px solid ${GOLD_FAINT}` }}><RenderMd text={sec.content} /></div>}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── 主页面 ──────────────────────────────────
export default function ReportsPage() {
  const [email, setEmail]   = useState("");
  const [token, setToken]   = useState("");
  const [err, setErr]       = useState("");
  const [detail, setDetail] = useState<any>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const e = q.get("email") || "";
    const t = q.get("token") || "";
    setEmail(e); setToken(t);
    if (!e || !t) setErr("参数缺失");
  }, []);

  const { data, isLoading } = trpc.bazi.getReportsByEmail.useQuery(
    { email, token },
    { enabled: !!email && !!token }
  );
  const reports: any[] = (data as any)?.reports ?? [];
  const total = (data as any)?.total ?? 0;

  const openReport = async (r: any) => {
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/trpc/bazi.getReportDetail?input=${encodeURIComponent(JSON.stringify({ email, token, reportId: r.id }))}`);
      const d = await res.json();
      const report = d?.result?.data ?? d;
      if (report) setDetail(report);
    } catch { /* ignore */ }
    finally { setLoadingDetail(false); }
  };

  if (isLoading || loadingDetail) return <Loader />;
  if (err) return <Status icon="⚠" title="无法加载报告" desc={err} />;
  if (detail) return <div style={{ padding:"1.25rem", background:BG_PAGE, minHeight:"100vh" }}><div style={{ maxWidth:680, margin:"0 auto" }}><Detail report={detail} onBack={() => setDetail(null)} /></div></div>;

  return (
    <div style={{ padding:"1.25rem", background:BG_PAGE, minHeight:"100vh" }}>
      <div style={{ maxWidth:680, margin:"0 auto" }}>
        <div style={{ textAlign:"center", marginBottom:"1rem" }}>
          <p style={{ fontFamily:SERIF, fontSize:"1.1rem", fontWeight:700, color:HEADING_CLR, margin:"0 0 0.2rem" }}>我的报告</p>
          <p style={{ fontFamily:SANS, fontSize:"0.7rem", color:MUTED_CLR, margin:0 }}>共 {total} 份命理报告</p>
        </div>
        {reports.length === 0
          ? <Status icon="📄" title="暂无命理报告" desc="完成一次排盘并购买后，报告将自动出现在这里" />
          : <div style={{ display:"flex", flexDirection:"column", gap:"0.75rem" }}>{reports.map(r => <Card key={r.id} r={r} onClick={() => openReport(r)} />)}</div>
        }
        <div style={{ textAlign:"center", marginTop:"2rem", paddingBottom:"1rem" }}>
          <p style={{ fontFamily:SERIF, fontSize:"0.65rem", color:MUTED_CLR, margin:0, opacity:0.6 }}>由 <span style={{ color:GOLD }}>OraSage</span> 提供 · 仅供参考</p>
        </div>
      </div>
    </div>
  );
}

function Loader() {
  return <div style={{ padding:"3rem", background:BG_PAGE, minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center" }}>
    <div style={{ textAlign:"center" }}>
      <div style={{ width:32, height:32, borderRadius:"50%", border:`2px solid ${GOLD_FAINT}`, borderTopColor:GOLD, animation:"spin 0.8s linear infinite", margin:"0 auto 1rem" }} />
      <p style={{ fontFamily:SERIF, fontSize:"0.85rem", color:MUTED_CLR }}>加载中...</p>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  </div>;
}
function Status({ icon, title, desc }: { icon:string; title:string; desc:string }) {
  return <div style={{ padding:"3rem 1rem", background:BG_PAGE, minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center" }}>
    <div style={{ textAlign:"center", background:CARD_BG, borderRadius:16, padding:"2rem", maxWidth:400, boxShadow:"0 2px 12px rgba(46,41,91,0.06)", border:`1px solid ${BORDER_CLR}` }}>
      <p style={{ fontFamily:SERIF, fontSize:"1.1rem", color:HEADING_CLR, marginBottom:"0.25rem" }}>{icon} {title}</p>
      <p style={{ fontFamily:SANS, fontSize:"0.8rem", color:MUTED_CLR }}>{desc}</p>
    </div>
  </div>;
}

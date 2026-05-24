/**
 * 历史排盘记录页面
 * 墨金风格，与主页保持一致
 */
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { getLoginUrl } from "@/const";
import { Link } from "wouter";
import { toast } from "sonner";

// ─── 设计常量 ─────────────────────────────────────────────────────────────────
const G_BRIGHT  = "#f0d080";
const G_MID     = "#c8a84b";
const G_DIM     = "rgba(200,168,75,0.6)";
const G_FAINT   = "rgba(200,168,75,0.22)";
const G_GHOST   = "rgba(200,168,75,0.10)";
const SERIF     = "'ZCOOL XiaoWei','Noto Serif SC',serif";
const INK_DEEP  = "#0a0804";
const INK_PANEL = "rgba(18,14,8,0.92)";

function WuXingBar({ wuXing }: { wuXing: Record<string, number> }) {
  const WX_COLOR: Record<string, string> = {
    木: '#4ade80', 火: '#f87171', 土: '#fbbf24', 金: '#e2e8f0', 水: '#60a5fa',
  };
  const total = Object.values(wuXing).reduce((a, b) => a + b, 0) || 1;
  return (
    <div className="flex gap-1 mt-1">
      {Object.entries(wuXing).map(([wx, val]) => (
        <div key={wx} className="flex flex-col items-center gap-0.5">
          <div
            style={{
              width: "18px",
              height: `${Math.round((val / total) * 32)}px`,
              minHeight: "2px",
              background: WX_COLOR[wx] || G_FAINT,
              borderRadius: "1px",
              opacity: 0.7,
            }}
          />
          <span style={{ fontSize: "0.55rem", color: WX_COLOR[wx], fontFamily: SERIF }}>{wx}</span>
        </div>
      ))}
    </div>
  );
}

export default function HistoryPage() {
  const { user, isAuthenticated, loading } = useAuth();
  const { data: records, isLoading, refetch } = trpc.bazi.getRecords.useQuery(
    undefined,
    { enabled: isAuthenticated }
  );
  const deleteRecord = trpc.bazi.deleteRecord.useMutation({
    onSuccess: () => {
      toast.success("已删除");
      refetch();
    },
    onError: () => {
      toast.error("删除失败");
    },
  });

  if (loading) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center" style={{ background: INK_DEEP }}>
        <div className="w-8 h-8 rounded-full border-2 animate-spin" style={{ borderColor: `${G_FAINT} ${G_MID} ${G_MID} ${G_MID}` }} />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center gap-6" style={{ background: INK_DEEP }}>
        <p style={{ fontFamily: SERIF, color: G_DIM, fontSize: "0.875rem", letterSpacing: "0.2em" }}>
          请先登录以查看历史记录
        </p>
        <a
          href={getLoginUrl()}
          style={{
            fontFamily: SERIF,
            fontSize: "0.8rem",
            letterSpacing: "0.2em",
            color: G_BRIGHT,
            textDecoration: "none",
            padding: "0.5rem 1.5rem",
            border: `1px solid ${G_MID}`,
            borderRadius: "2px",
          }}
        >
          登录
        </a>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full" style={{ background: INK_DEEP }}>
      <div className="w-full mx-auto min-h-screen flex flex-col" style={{ maxWidth: "430px", background: INK_PANEL }}>
        {/* 顶部导航 */}
        <div className="flex items-center justify-between px-5 py-3" style={{ borderBottom: `1px solid ${G_FAINT}` }}>
          <Link href="/">
            <span
              className="flex items-center gap-2 cursor-pointer"
              style={{ fontFamily: SERIF, fontSize: "0.75rem", letterSpacing: "0.1em", color: G_DIM }}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6"/>
              </svg>
              返回
            </span>
          </Link>
          <span style={{ fontFamily: SERIF, fontSize: "0.75rem", letterSpacing: "0.25em", color: G_MID }}>
            历史记录
          </span>
          <span style={{ fontFamily: SERIF, fontSize: "0.7rem", color: G_DIM }}>
            {user?.name || ""}
          </span>
        </div>

        {/* 内容区 */}
        <div className="flex-1 px-5 py-6">
          {isLoading ? (
            <div className="flex justify-center py-16">
              <div className="w-8 h-8 rounded-full border-2 animate-spin" style={{ borderColor: `${G_FAINT} ${G_MID} ${G_MID} ${G_MID}` }} />
            </div>
          ) : !records || records.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 gap-4">
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke={G_FAINT} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <polyline points="14 2 14 8 20 8"/>
                <line x1="16" y1="13" x2="8" y2="13"/>
                <line x1="16" y1="17" x2="8" y2="17"/>
                <polyline points="10 9 9 9 8 9"/>
              </svg>
              <p style={{ fontFamily: SERIF, color: G_DIM, fontSize: "0.8rem", letterSpacing: "0.2em" }}>
                暂无排盘记录
              </p>
              <Link href="/">
                <span
                  style={{
                    fontFamily: SERIF,
                    fontSize: "0.75rem",
                    letterSpacing: "0.15em",
                    color: G_MID,
                    cursor: "pointer",
                    padding: "0.375rem 1rem",
                    border: `1px solid ${G_FAINT}`,
                    borderRadius: "2px",
                  }}
                >
                  立即排盘
                </span>
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <p style={{ fontFamily: SERIF, fontSize: "0.65rem", letterSpacing: "0.2em", color: G_DIM, marginBottom: "0.5rem" }}>
                共 {records.length} 条记录
              </p>
              {records.map((record) => {
                const summary = record.resultSummary as Record<string, unknown> | null;
                const isCouple = record.type === "couple";
                const createdAt = new Date(record.createdAt).toLocaleDateString("zh-CN", {
                  year: "numeric", month: "2-digit", day: "2-digit",
                  hour: "2-digit", minute: "2-digit",
                });
                return (
                  <div
                    key={record.id}
                    className="relative"
                    style={{
                      background: G_GHOST,
                      border: `1px solid ${G_FAINT}`,
                      borderRadius: "2px",
                      padding: "0.875rem 1rem",
                    }}
                  >
                    {/* 类型标签 */}
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span
                          style={{
                            fontFamily: SERIF,
                            fontSize: "0.6rem",
                            letterSpacing: "0.1em",
                            color: isCouple ? "#a78bfa" : G_MID,
                            border: `1px solid ${isCouple ? "rgba(167,139,250,0.4)" : G_FAINT}`,
                            padding: "0.1rem 0.4rem",
                            borderRadius: "1px",
                          }}
                        >
                          {isCouple ? "合盘" : "单盘"}
                        </span>
                        <span style={{ fontFamily: SERIF, fontSize: "0.8rem", color: G_BRIGHT, letterSpacing: "0.05em" }}>
                          {record.name1}{isCouple && record.name2 ? ` × ${record.name2}` : ""}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm("确认删除此记录？")) {
                            deleteRecord.mutate({ id: record.id });
                          }
                        }}
                        style={{ color: "rgba(200,168,75,0.3)", background: "transparent", border: "none", cursor: "pointer", padding: "0.25rem" }}
                        onMouseEnter={(e) => (e.currentTarget.style.color = "rgba(248,113,113,0.7)")}
                        onMouseLeave={(e) => (e.currentTarget.style.color = "rgba(200,168,75,0.3)")}
                      >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="3 6 5 6 21 6"/>
                          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                          <path d="M10 11v6"/>
                          <path d="M14 11v6"/>
                        </svg>
                      </button>
                    </div>

                    {/* 摘要信息 */}
                    {summary && !isCouple && (
                      <div className="flex items-end gap-4">
                        <div>
                          <span style={{ fontFamily: SERIF, fontSize: "0.65rem", color: G_DIM, letterSpacing: "0.1em" }}>
                            日柱 <span style={{ color: G_BRIGHT, fontSize: "0.8rem" }}>{summary.riZhu as string || "—"}</span>
                          </span>
                          <span style={{ fontFamily: SERIF, fontSize: "0.65rem", color: G_DIM, letterSpacing: "0.1em", marginLeft: "0.75rem" }}>
                            {String(summary.strength ?? "")}
                          </span>
                        </div>
                        {summary.wuXing !== null && summary.wuXing !== undefined && typeof summary.wuXing === 'object' && !Array.isArray(summary.wuXing) && (
                          <WuXingBar wuXing={summary.wuXing as Record<string, number>} />
                        )}
                      </div>
                    )}
                    {summary && isCouple && (
                      <div>
                        <span style={{ fontFamily: SERIF, fontSize: "0.65rem", color: G_DIM, letterSpacing: "0.1em" }}>
                          合盘评分 <span style={{ color: G_BRIGHT, fontSize: "0.9rem" }}>{summary.score as number || "—"}</span>
                          <span style={{ color: G_MID, marginLeft: "0.5rem" }}>{summary.rating as string || ""}</span>
                        </span>
                      </div>
                    )}

                    {/* 时间 */}
                    <p style={{ fontFamily: SERIF, fontSize: "0.6rem", color: "rgba(200,168,75,0.3)", marginTop: "0.5rem", letterSpacing: "0.05em" }}>
                      {createdAt}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

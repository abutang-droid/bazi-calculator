import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { saveBaziRecord, getUserBaziRecords, deleteBaziRecord, getDb } from "./db";
import { purchases, baziReports } from "../drizzle/schema";
import { eq, desc } from "drizzle-orm";
import { invokeLLM } from "./_core/llm";
import { ENV } from "./_core/env";
import { PLAN_OPTIONS } from "@shared/types";
import fs from "fs";
import path from "path";

// ─── 工具函数 ──────────────────────────────────────────────────────────────

/** 将 Markdown 报告按 ### 标题分割为章节数组 */
export function parseSections(markdown: string): Array<{ title: string; content: string }> {
  const lines = markdown.split("\n");
  const sections: Array<{ title: string; content: string }> = [];
  let currentTitle = "";
  let currentLines: string[] = [];

  for (const line of lines) {
    const headingMatch = line.match(/^###\s+(.+)$/);
    if (headingMatch) {
      // 保存上一节（如果有内容）
      if (currentTitle) {
        sections.push({ title: currentTitle, content: currentLines.join("\n").trim() });
      }
      currentTitle = headingMatch[1].trim().replace(/[*#]/g, "");
      currentLines = [];
    } else {
      // 跳过分隔线和免责声明行
      if (line.trim() === "---" || line.trim().startsWith("*注：")) continue;
      currentLines.push(line.replace(/\*/g, ""));
    }
  }
  // 添加最后一节
  if (currentTitle) {
    sections.push({ title: currentTitle, content: currentLines.join("\n").trim() });
  }
  return sections;
}

// ─── 八字解读 Prompt 构建 ──────────────────────────────────────────────────────

function buildSingleBaziPrompt(data: Record<string, unknown>, lang = "zh-CN"): string {
  const {
    name, gender, birthStr, riZhu, strength, favorable, unfavorable,
    wuXing, mingLiSummary, daYun, shensha, shiShen, birthCity, trueSolarNote,
    year, month, day, hour,
  } = data as Record<string, unknown>;

  const genderStr = gender === "male" ? "男" : "女";
  const wxObj = wuXing as Record<string, number> | undefined;
  const wxStr = wxObj ? Object.entries(wxObj).map(([k, v]) => k + v).join("、") : "";
  const favStr = Array.isArray(favorable) ? (favorable as string[]).join("、") : "";
  const unfavStr = Array.isArray(unfavorable) ? (unfavorable as string[]).join("、") : "";
  const pillars = [year, month, day, hour] as Array<{ gan: string; zhi: string; naYin?: string } | undefined>;
  const pillarLabels = ["年柱", "月柱", "日柱", "时柱"];
  const pillarStr = pillars.map((p, i) => p ? pillarLabels[i] + "：" + p.gan + p.zhi + "（" + (p.naYin ?? "") + "）" : "").filter(Boolean).join("，");
  const dyArr = Array.isArray(daYun) ? (daYun as Array<{ age: number; ganzhi: string; startYear: number }>) : [];
  const dyStr = dyArr.slice(0, 6).map(d => d.age + "岁起 " + d.ganzhi + "（" + d.startYear + "年）").join("；");
  const ssObj = shensha as Record<string, string[]> | undefined;
  const ssStr = ssObj ? Object.entries(ssObj).filter(([, v]) => v.length > 0).map(([k, v]) => k + "：" + v.join("、")).join("；") : "";
  const stObj = shiShen as Record<string, string> | undefined;
  const stStr = stObj ? Object.entries(stObj).map(([k, v]) => k + "→" + v).join("、") : "";

  const birthNote = birthCity ? "，" + birthCity : "";
  const solarNote = trueSolarNote ? "（" + trueSolarNote + "）" : "";

  const L: Record<string, string> = {
    "zh-CN": "你是一位铁口直断派八字命理顾问，名为 OraSage。严格按照《铁口直断》手册的 4 层过滤 + 裁决引擎进行分析，每句结论有算法依据。输出 7 章节的完整命理报告。当前年份是 2026 年。\n\n报告的每个章节必须用简体中文撰寫，不要使用英文或其他语言。\n\n",
    "zh-TW": "你是一位鐵口直斷派八字命理顧問，名為 OraSage。嚴格按照《鐵口直斷》手冊的 4 層過濾 + 裁決引擎進行分析，每句結論有演算法依據。輸出 7 章節的完整命理報告。當前年份是 2026 年。\n\n報告的每個章節必須用繁體中文撰寫，不要使用英文或其他語言。\n\n",
    en: "You are a BaZi consultant named OraSage, Tie Kou Zhi Duan school. Follow 4-layer filtering + verdict engine. Every conclusion needs algorithm basis. Output 7-chapter report. Current year is 2026.\n\nEvery single chapter of this report MUST be written entirely in English. Even though the birth data contains Chinese characters, you must write the analysis and narrative in English. Do not write any part of the report in Chinese.\n\n",
    "pt-BR": "Você é um consultor BaZi chamado OraSage, escola Tie Kou Zhi Duan. Siga 4 camadas de filtragem + mecanismo de veredito. Cada conclusão precisa de base algorítmica. Gere relatório de 7 capítulos. Ano atual é 2026.\n\nCada capítulo deste relatório deve ser escrito inteiramente em Português (Brasil). Embora os dados de nascimento contenham caracteres chineses, você deve escrever a análise e a narrativa em Português. Não escreva nenhuma parte do relatório em Chinês.\n\n",
  };

  const DH: Record<string, string> = {
    "zh-CN": "的排盘数据",
    "zh-TW": "的排盤數據",
    en: " - Birth Data",
    "pt-BR": " - Dados de Nascimento",
  };

  const LB: Record<string, string> = {
    "zh-CN": "出生",
    "zh-TW": "出生",
    en: "Birth",
    "pt-BR": "Nascimento",
  };
  const LPZ: Record<string, string> = {
    "zh-CN": "四柱", "zh-TW": "四柱", en: "Four Pillars", "pt-BR": "Quatro Pilares",
  };
  const LRZ: Record<string, string> = {
    "zh-CN": "日柱", "zh-TW": "日柱", en: "Day Master", "pt-BR": "Day Master",
  };
  const LWX: Record<string, string> = {
    "zh-CN": "五行", "zh-TW": "五行", en: "WuXing", "pt-BR": "WuXing",
  };
  const LXY: Record<string, string> = {
    "zh-CN": "喜用神", "zh-TW": "喜用神", en: "Favorable", "pt-BR": "Favorável",
  };
  const LJJ: Record<string, string> = {
    "zh-CN": "忌神", "zh-TW": "忌神", en: "Unfavorable", "pt-BR": "Desfavorável",
  };
  const LSS: Record<string, string> = {
    "zh-CN": "十神", "zh-TW": "十神", en: "10 Spirits", "pt-BR": "10 Espíritos",
  };
  const LSH: Record<string, string> = {
    "zh-CN": "神煞", "zh-TW": "神煞", en: "Gods & Demons", "pt-BR": "Deuses & Demônios",
  };
  const LDY: Record<string, string> = {
    "zh-CN": "大运", "zh-TW": "大運", en: "DaYun", "pt-BR": "DaYun",
  };

  const sections: Record<string, string> = {
    "zh-CN": "## 报告结构（7 章节，用 ### 分隔）\n\n### 命盘总览\n综合四层分析：日主能量、格局类型、季节调候、原局冲合。\n\n### 性格与天赋\n格局+调候解释性格，每句话标注[依据：xxx]。\n\n### 事业与财富\n财星（现金流）、官杀（压力/市场）、印星（平台/背书）。\n\n### 感情与关系\n夫妻宫（日支）+ 感情星 + 合冲判断。\n\n### 健康与能量管理\n五行偏颇 + 季节熵值。\n\n### 大运流年推演\n岁运并临/天克地冲 + 死锁点判定。\n\n### 开运建议\n方位、颜色、日常行为对冲方案。\n\n---\n注：本报告由 OraSage 生成，仅供参考。",
    "zh-TW": "## 報告結構（7 章節，用 ### 分隔）\n\n### 命盤總覽\n綜合四層分析：日主能量、格局類型、季節調候、原局沖合。\n\n### 性格與天賦\n格局+調候解釋性格。\n\n### 事業與財富\n財星（現金流）、官殺（壓力/市場）、印星（平台/背書）。\n\n### 感情與關係\n夫妻宮（日支）+ 感情星 + 合沖判斷。\n\n### 健康與能量管理\n五行偏頗 + 季節熵值。\n\n### 大運流年推演\n歲運並臨/天剋地沖 + 死鎖點判定。\n\n### 開運建議\n方位、顏色、日常行為。\n\n---\n註：本報告由 OraSage 生成，僅供參考。",
    en: "## Report Structure (7 chapters, use ###)\n\n### 1. Destiny Overview\n4-layer analysis: Day Master energy, Pattern type, seasonal climate, original chart conflicts.\n\n### 2. Character & Talents\nPattern + climate explains personality. Mark [Basis: xxx].\n\n### 3. Career & Wealth\nWealth Star (cash flow), Officer Star (pressure), Seal Star (platform).\n\n### 4. Relationships & Love\nSpouse Palace + Relationship Stars + Combination/Clash.\n\n### 5. Health & Energy\nWuXing imbalance + seasonal entropy.\n\n### 6. DaYun & Yearly Forecast\nYear-Destiny conjunction, Heaven/Earth Clash threshold + Deadlock.\n\n### 7. Lucky Tips\nDirections, colors, daily habits remedies.\n\n---\nNote: By OraSage. For reference only.",
    "pt-BR": "## Estrutura do Relatório (7 capítulos, use ###)\n\n### 1. Visão Geral\nAnálise de 4 camadas: energia Day Master, tipo de Padrão, clima sazonal, conflitos do mapa.\n\n### 2. Caráter & Talentos\nPadrão + clima explica personalidade. Marque [Base: xxx].\n\n### 3. Carreira & Riqueza\nEstrela da Riqueza (fluxo de caixa), Oficial (pressão), Selo (plataforma).\n\n### 4. Relacionamentos\nPalácio do Cônjuge + Estrelas + Combinação/Conflito.\n\n### 5. Saúde & Energia\nDesequilíbrio WuXing + entropia sazonal.\n\n### 6. Previsão Anual\nConjunção Ano-Destino, Conflito Celeste/Terrestre + Deadlock.\n\n### 7. Dicas da Sorte\nDireções, cores, hábitos.\n\n---\nNota: Por OraSage. Apenas para referência.",
  };

  let r = (L[lang] || L["zh-CN"]);
  r += "## " + name + "（" + genderStr + "）" + (DH[lang] || DH["zh-CN"]) + "\n\n";
  r += "- **" + (LB[lang] || LB["zh-CN"]) + "**：" + birthStr + birthNote + solarNote + "\n";
  r += "- **" + (LPZ[lang] || LPZ["zh-CN"]) + "**：" + pillarStr + "\n";
  r += "- **" + (LRZ[lang] || LRZ["zh-CN"]) + "**：" + riZhu + "，日主" + strength + "\n";
  r += "- **" + (LWX[lang] || LWX["zh-CN"]) + "**：" + wxStr + "\n";
  r += "- **" + (LXY[lang] || LXY["zh-CN"]) + "**：" + favStr + "　**" + (LJJ[lang] || LJJ["zh-CN"]) + "**：" + unfavStr + "\n";
  r += "- **" + (LSS[lang] || LSS["zh-CN"]) + "**：" + stStr + "\n";
  r += "- **" + (LSH[lang] || LSH["zh-CN"]) + "**：" + ssStr + "\n";
  r += "- **" + (LDY[lang] || LDY["zh-CN"]) + "**：" + dyStr + "\n\n";
  r += sections[lang] || sections["zh-CN"];
  return r;
}
function buildDoubleBaziPrompt(data: Record<string, unknown>): string {
  const { person1, person2, score, rating, scoreDetails } = data as {
    person1: Record<string, unknown>;
    person2: Record<string, unknown>;
    score: number;
    rating: string;
    scoreDetails: Array<{ label: string; score: number; detail: string }>;
  };

  const p1 = person1;
  const p2 = person2;
  const detailStr = (scoreDetails || [])
    .map(d => `${d.label}（${d.score}分）：${d.detail}`)
    .join("\n- ");

  return `你是一位融合传统命理与现代心理学的东方神秘学顾问，擅长将合盘分析转化为温暖、有洞察力的关系指引。

请根据以下双人合盘数据，撰写一份**个性化合盘解读报告**。

## 合盘数据

**${p1.name}（${p1.gender === "male" ? "男" : "女"}）**
- 日柱：${p1.riZhu}，日主强弱：${p1.strength}
- 五行：${p1.wuXing ? Object.entries(p1.wuXing as Record<string, number>).map(([k, v]) => `${k}${v}`).join("、") : ""}
- 喜用神：${Array.isArray(p1.favorable) ? (p1.favorable as string[]).join("、") : ""}

**${p2.name}（${p2.gender === "male" ? "男" : "女"}）**
- 日柱：${p2.riZhu}，日主强弱：${p2.strength}
- 五行：${p2.wuXing ? Object.entries(p2.wuXing as Record<string, number>).map(([k, v]) => `${k}${v}`).join("、") : ""}
- 喜用神：${Array.isArray(p2.favorable) ? (p2.favorable as string[]).join("、") : ""}

**合盘总分**：${score}分（${rating}）

**各维度评分**：
- ${detailStr}

## 报告要求

请按以下结构撰写，语言温暖、有洞察力，从命理与心理学双重视角解读这段关系：

### 缘分总评
用 2-3 段话描述两人的整体缘分质量，命盘的契合点与互补之处。

### 五行与能量互动
分析两人五行如何相互影响，谁给谁带来能量，谁在关系中更需要被滋养。

### 性格互动模式
从日柱、十神解读两人的性格碰撞，相处中的默契与摩擦点。

### 感情与婚姻展望
结合合盘评分，分析这段关系的长期发展潜力、需要共同努力的方向。

### 关系中的成长功课
每个人在这段关系中能学到什么，如何让彼此都成为更好的人。

### 给两人的建议
3 条具体、可操作的相处建议，帮助两人扬长避短、深化连接。

### 一句话总结
用一句富有诗意的话，概括这段缘分的核心主题。

---
*注：本报告结合传统命理与现代心理学，仅供参考，不构成任何决策依据。*`;
}

function buildFreeInsightPrompt(data: Record<string, unknown>, lang = "zh-CN"): string {
  const {
    name, gender, birthStr, riZhu, strength, wuXing, favorable, unfavorable,
    year, month, day, hour, shiShen, shensha
  } = data;

  const genderStr = gender === "male" ? "男" : "女";
  const wxStr = wuXing
    ? Object.entries(wuXing as Record<string, number>).map(([k, v]) => `${k}${v}`).join("、")
    : "";
  const favStr = Array.isArray(favorable) ? (favorable as string[]).join("、") : "";
  const unfavStr = Array.isArray(unfavorable) ? (unfavorable as string[]).join("、") : "";
  const pillars = [year, month, day, hour] as Array<{ gan: string; zhi: string } | undefined>;
  const pillarStr = pillars.map((p, i) => p ? `${p?.gan || ''}${p?.zhi || ''}` : "").filter(Boolean).join(" ");
  const stObj = shiShen as Record<string, string> | undefined;
  const stStr = stObj ? Object.entries(stObj).map(([k, v]) => `${k}→${v}`).join("、") : "";
  const ssObj = shensha as Record<string, string[]> | undefined;

  const langHeaders: Record<string, string> = {
    "zh-CN": "你是铁口直断派八字命理顾问。根据排盘数据做两层分析，输出 JSON。当前年份是 2026 年。\n\n",
    "zh-TW": "你是鐵口直斷派八字命理顧問。根據排盤數據做兩層分析，輸出 JSON。當前年份是 2026 年。\n\n",
    en: "You are a Tie Kou Zhi Duan BaZi consultant. Analyze the data in 2 layers and output JSON. Current year is 2026.\n\nAll JSON field values must be written in English.\n\n",
    "pt-BR": "Você é um consultor BaZi Tie Kou Zhi Duan. Analise os dados em 2 camadas e gere JSON. Ano atual é 2026.\n\nTodos os valores dos campos JSON devem ser escritos em Português.\n\n",
  };

  const fieldLabels: Record<string, string> = {
    "zh-CN": "出生", "zh-TW": "出生", en: "Birth", "pt-BR": "Nascimento",
  };
  const fieldPZ: Record<string, string> = {
    "zh-CN": "四柱", "zh-TW": "四柱", en: "Pillars", "pt-BR": "Pilares",
  };
  const fieldStrength: Record<string, string> = {
    "zh-CN": "日主强弱", "zh-TW": "日主強弱", en: "DM Strength", "pt-BR": "Força DM",
  };
  const fieldWX: Record<string, string> = {
    "zh-CN": "五行分布", "zh-TW": "五行分佈", en: "WuXing", "pt-BR": "WuXing",
  };

  const jsonDesc: Record<string, Record<string, string>> = {
    "zh-CN": {
      title: "4字标题，'格局特征+定性'，如'财旺身弱'或'印绶护身'",
      matrix: "20-40字，说明日主强弱+五行喜忌的简要判断，准确描述能量状态",
      pattern: "15-30字，说明是什么格局、成败如何、有无相神（补丁）",
      personality: "25-45字，基于格局和五行解释性格核心特质",
      risk: "20-40字，一句话风险提示，结合流年（2026年）给出关键预警",
      lucky: "幸运色: XX、XX ｜ 幸运方位: XX",
    },
    "zh-TW": {
      title: "4字標題，'格局特徵+定性'，如'財旺身弱'或'印綬護身'",
      matrix: "20-40字，說明日主強弱+五行喜忌的簡要判斷",
      pattern: "15-30字，說明什麼格局、成敗如何、有無相神（補丁）",
      personality: "25-45字，基於格局和五行解釋性格核心特質",
      risk: "20-40字，一句話風險提示，結合流年（2026年）給出關鍵預警",
      lucky: "幸運色: XX、XX ｜ 幸運方位: XX",
    },
    en: {
      title: "4-word title, 'Pattern+Characteristic', e.g. 'Wealth Strong Body Weak'",
      matrix: "20-40 words, Day Master strength + WuXing preference summary",
      pattern: "15-30 words, pattern type, success/fail, supporting element",
      personality: "25-45 words, character core based on pattern and WuXing",
      risk: "20-40 words, one-sentence risk alert based on 2026 yearly analysis",
      lucky: "Lucky Color: XX, XX | Lucky Direction: XX",
    },
    "pt-BR": {
      title: "Título de 4 palavras, 'Padrão+Característica', ex: 'Riqueza Forte Corpo Fraco'",
      matrix: "20-40 palavras, resumo da força do Day Master + preferência WuXing",
      pattern: "15-30 palavras, tipo de padrão, sucesso/falha, elemento de suporte",
      personality: "25-45 palavras, núcleo do caráter baseado no padrão e WuXing",
      risk: "20-40 palavras, alerta de risco de uma frase com base em 2026",
      lucky: "Cor da Sorte: XX, XX | Direção da Sorte: XX",
    },
  };

  const fields = fieldLabels[lang] || fieldLabels["zh-CN"];
  const pz = fieldPZ[lang] || fieldPZ["zh-CN"];
  const st = fieldStrength[lang] || fieldStrength["zh-CN"];
  const wx = fieldWX[lang] || fieldWX["zh-CN"];

  const desc = jsonDesc[lang] || jsonDesc["zh-CN"];

  return (langHeaders[lang] || langHeaders["zh-CN"])
    + `## ${name}（${genderStr}）的排盘\n\n`
    + `- ${fields}：${birthStr}\n`
    + `- ${pz}：${pillarStr}\n`
    + `- 日柱：${riZhu}\n`
    + `- ${st}：${strength}\n`
    + `- ${wx}：${wxStr}\n`
    + `- 喜用神：${favStr}，忌神：${unfavStr}\n`
    + `- 十神：${stStr}\n\n`
    + `## 分析层级\n\n### Layer A — 静态矩阵\n根据日主强弱和五行分布，判断基础能量状态。\n\n### Layer B — 格局定型\n根据月令和透干情况，判断格局类型（财格/官格/印格/食伤格等）及成败。\n\n`
    + `## 输出 JSON\n\n{\n`
    + `  "title": "${desc.title}",\n`
    + `  "matrix": "${desc.matrix}",\n`
    + `  "pattern": "${desc.pattern}",\n`
    + `  "personality": "${desc.personality}",\n`
    + `  "risk": "${desc.risk}",\n`
    + `  "lucky": "${desc.lucky}"\n`
    + `}\n\n只返回 JSON，不要其他文字。`;
}

export const verifyWooOrderProc = publicProcedure
  .input(z.object({
    orderId: z.union([z.string(), z.number()]),
    planType: z.enum(["basic", "advanced", "premium"]).optional(),
  }))
  .query(async ({ input }) => {
    const wpUrl = ENV.wordpressUrl;
    const ck = ENV.wpWooKey;
    const cs = ENV.wpWooSecret;
    if (!wpUrl || !ck || !cs) {
      return { verified: false, error: "WooCommerce API not configured" };
    }
    try {
      const auth = Buffer.from(ck + ":" + cs).toString("base64");
      const res = await fetch(`${wpUrl}/wp-json/wc/v3/orders/${input.orderId}`, {
        headers: { authorization: "Basic " + auth },
      });
      if (!res.ok) return { verified: false, error: "Order not found" };
      const order = await res.json();

      const validStatuses = ["completed", "processing", "on-hold"];
      if (!validStatuses.includes(order.status)) {
        return { verified: false, error: "Order not paid" };
      }

      const productIds = (order.line_items || []).map((i: any) => i.product_id);
      const planProductMap: Record<string, number[]> = {
        basic: [342],
        advanced: [486, 2226],
        premium: [488, 3591],
      };
      const allowed = input.planType ? (planProductMap[input.planType] || []) : [342, 486, 488, 2226, 3591];
      const matched = productIds.some((pid: number) => allowed.includes(pid));

      return { verified: matched, orderId: input.orderId, status: order.status, total: order.total, productIds, matched };
    } catch (e: any) {
      return { verified: false, error: e.message };
    }
  });

export const appRouter = router({
  system: systemRouter,
  verifyWooOrder: verifyWooOrderProc,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  bazi: router({
    /** 获取付费方案列表（公开接口） */
    getPlans: publicProcedure.query(() => {
      return PLAN_OPTIONS;
    }),

    /** AI 城市查询（公开接口） */
    lookupCity: publicProcedure
      .input(z.object({ query: z.string().min(1).max(200) }))
      .mutation(async ({ input }) => {
        const prompt = `用户输入了一个城市名称"${input.query}"，请识别这个城市并返回 JSON：

{
  "city": "城市中文名",
  "country": "国家（如\"中国\"、\"美国\"）",
  "province": "省份/州",
  "lng": 经度数字（WGS84）,
  "lat": 纬度数字（WGS84）,
  "timezone": "时区偏移（如\"+8\"、\"-5\"）"
}

如果无法识别该城市，返回 null。
只返回 JSON，不要其他文字。`;

        const response = await invokeLLM({
          messages: [
            { role: "system", content: "你是一个地理信息助手。只返回 JSON，不要解释。" },
            { role: "user", content: prompt },
          ],
        });

        const content = response.choices?.[0]?.message?.content;
        if (!content) return null;

        try {
          const raw = typeof content === "string" ? content
            : (content as Array<{ type: string; text?: string }>).map(c => c.text ?? "").join("");
          // 提取 JSON（LLM 可能包含 markdown 代码块）
          const jsonMatch = raw.match(/\{[\s\S]*\}/);
          if (!jsonMatch) return null;
          const parsed = JSON.parse(jsonMatch[0]);
          if (!parsed || !parsed.city) return null;
          return {
            city: String(parsed.city),
            country: String(parsed.country || "未知"),
            province: String(parsed.province || ""),
            lng: Number(parsed.lng),
            lat: Number(parsed.lat),
            timezone: String(parsed.timezone || "+8"),
          };
        } catch {
          return null;
        }
      }),

    /** AI 解读（公开接口，无需登录） */
    analyze: publicProcedure
      .input(z.object({
        type: z.enum(["single", "couple"]),
        lang: z.enum(["zh-CN", "zh-TW", "en", "pt-BR"]).default("zh-CN"),
        resultData: z.record(z.string(), z.unknown()),
      }))
      .mutation(async ({ input }) => {
        const prompt = input.type === "single"
          ? buildSingleBaziPrompt(input.resultData, input.lang)
          : buildDoubleBaziPrompt(input.resultData);

        const langMap: Record<string, string> = {
          "zh-CN": "用中文（简体）撰写，",
          "zh-TW": "用中文（繁体）撰写，",
          en: "Write in English, ",
          "pt-BR": "Escreva em Português (Brasil), ",
        };
        const langGuide = langMap[input.lang] ?? "用中文（简体）撰写，";

        const response = await invokeLLM({
          messages: [
            {
              role: "system",
              content: langGuide + "你是铁口直断派命理顾问 OraSage，严格遵循《铁口直断》手册的四层过滤+裁决引擎进行分析。每句结论必须有'算法依据'，语言犀利、一针见血。避免感性修饰词，使用'我们'或'OraSage'自称。当前年份是 2026 年，所有流年分析以 2026 年为基准，不要提及 2025 年或更早的年份。",
            },
            { role: "user", content: prompt },
          ],
        });

        const rawContent = response.choices?.[0]?.message?.content;
        if (!rawContent) throw new Error("LLM 返回内容为空");
        const content = typeof rawContent === "string"
          ? rawContent
          : (rawContent as Array<{ type: string; text?: string }>).map(c => c.text ?? "").join("");

        // 解析 Markdown 章节：按 ### 标题分割
        const sections = parseSections(content);
        return { report: content, sections };
      }),

    /** 免费命理解读（轻量，只返回 6 个字段） */
    freeInsight: publicProcedure
      .input(z.object({
        lang: z.enum(["zh-CN", "zh-TW", "en", "pt-BR"]).default("zh-CN"),
        resultData: z.record(z.string(), z.unknown()),
      }))
      .mutation(async ({ input }) => {
        const prompt = buildFreeInsightPrompt(input.resultData, input.lang);

        const langMap: Record<string, string> = {
          "zh-CN": "用中文（简体）撰写，",
          "zh-TW": "用中文（繁体）撰写，",
          en: "Write in English, ",
          "pt-BR": "Escreva em Português (Brasil), ",
        };
        const langGuide = langMap[input.lang] ?? "用中文（简体）撰写，";

        const response = await invokeLLM({
          messages: [
            { role: "system", content: langGuide + "你是铁口直断派的专业东方命理顾问。根据用户的实际排盘数据，生成个性化的简短命理解读。当前年份是 2026 年，所有分析以 2026 年为基准，不要提及 2025 年或更早的年份。只返回 JSON，不要 markdown 代码块。" },
            { role: "user", content: prompt },
          ],
        });

        const rawContent = response.choices?.[0]?.message?.content;
        if (!rawContent) throw new Error("LLM 返回内容为空");
        const content = typeof rawContent === "string" ? rawContent : "";
        try {
          const jsonMatch = content.match(/\{[\s\S]*\}/);
          if (!jsonMatch) throw new Error("No JSON found");
          return JSON.parse(jsonMatch[0]);
        } catch {
          return {
            title: "命格不凡，自有天机",
            traits: "您的八字蕴含独特能量，建议深入解读以了解完整命理格局。",
            career: "适合发挥自身五行优势的行业方向。",
            partner: "根据五行互补原则选择合作伙伴。",
            risk: `2026年需关注自身五行平衡，注意身心调节。`,
            lucky: "幸运色: 金色、紫色 ｜ 幸运方位: 东南",
          };
        }
      }),

    /** 保存排盘记录（需登录） */
    saveRecord: protectedProcedure
      .input(z.object({
        type: z.enum(["single", "couple"]),
        name1: z.string().max(64),
        name2: z.string().max(64).optional(),
        inputData: z.any(),
        resultSummary: z.any().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        await saveBaziRecord({
          userId: ctx.user.id,
          type: input.type,
          name1: input.name1,
          name2: input.name2 ?? null,
          inputData: input.inputData,
          resultSummary: input.resultSummary ?? null,
        });
        return { success: true };
      }),

    /** 获取用户历史排盘记录（需登录） */
    getRecords: protectedProcedure
      .input(z.object({ limit: z.number().min(1).max(50).default(20) }).optional())
      .query(async ({ ctx, input }) => {
        const records = await getUserBaziRecords(ctx.user.id, input?.limit ?? 20);
        return records;
      }),

    /** 删除排盘记录（需登录） */
    deleteRecord: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await deleteBaziRecord(input.id, ctx.user.id);
        return { success: true };
      }),

    /** 购买方案（查询订单邮箱 + 推送报告到用户中心） */
    /** 该接口同时支持 batch=1 POST 和直接 POST body */
    buyPlan: publicProcedure
      .input(z.object({
        planType: z.enum(["basic", "advanced", "premium"]),
        email: z.string().optional().default(''),
        name: z.string().optional().default(''),
        wooOrderId: z.union([z.string(), z.number()]).optional(),
        inputSummary: z.any().optional(),
        reportContent: z.string().optional().default(''),
        sections: z.any().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        try {
        const db = await getDb();
        const priceMap = { basic: "69", advanced: "699", premium: "1999" };
        // DB 写入允许降级：数据库不可用时依然要继续执行报告推送
        if (db) {
          try {
            await db.insert(purchases).values({
              userId: ctx.user?.id ?? 0,
              baziRecordId: null,
              planType: input.planType,
              price: priceMap[input.planType],
              stripePaymentId: null,
              status: "completed",
              name: input.name ?? null,
              inputSummary: input.inputSummary ?? null,
            });
          } catch (e) {
            console.error('[buyPlan] Failed to insert purchase record:', e);
          }
        } else {
          console.warn('[buyPlan] Database not available — skipping purchase record, still pushing report');
        }

        // 推送报告到 WordPress 用户中心
        // 优先级：已登录用户 ctx.user.email → 前端传入 email → WC API 查订单
        if (input.reportContent) {
          let email = ctx.user?.email || '';       // 已登录：自动取 email
          let buyerName = input.name || ctx.user?.name || '';

          // 未登录用户：用前端传入的 email
          if (!email && input.email) {
            email = input.email;
          }

          // 兜底：从 WooCommerce API 查订单获取邮箱
          if (!email && input.wooOrderId) {
            try {
              const wpUrl = ENV.wordpressUrl;
              const ck = ENV.wpWooKey;
              const cs = ENV.wpWooSecret;
              console.log('[WordPress] Fetching order email from WC API. orderId:', input.wooOrderId, 'wpUrl:', wpUrl);
              if (wpUrl && ck && cs) {
                const auth = Buffer.from(ck + ":" + cs).toString("base64");
                const orderRes = await fetch(`${wpUrl}/wp-json/wc/v3/orders/${input.wooOrderId}`, {
                  headers: { authorization: "Basic " + auth },
                });
                console.log('[WordPress] WC API response status:', orderRes.status);
                if (orderRes.ok) {
                  const order = await orderRes.json() as any;
                  console.log('[WordPress] Order billing:', JSON.stringify(order?.billing));
                  email = order?.billing?.email || '';
                  const firstName = order?.billing?.first_name || '';
                  const lastName = order?.billing?.last_name || '';
                  buyerName = buyerName || [firstName, lastName].filter(Boolean).join(' ');
                } else {
                  const body = await orderRes.text();
                  console.error('[WordPress] WC API error:', orderRes.status, body.substring(0, 300));
                }
              } else {
                console.warn('[WordPress] Missing WC API credentials. wpUrl:', wpUrl, 'ck:', !!ck, 'cs:', !!cs);
              }
            } catch (e) {
              console.error('[buyPlan] Failed to fetch WooCommerce order email:', e);
            }
          } else if (!email) {
            console.warn('[WordPress] No wooOrderId provided and no direct email');
          }

          if (email) {
            let reportUrl = '';
            try {
              // ① 生成静态 HTML 报告，保存到 public/reports/
              const reportId = `report_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
              const fileName = `${reportId}.html`;
              // 与 serveStatic distPath 对齐：production = server/_core/public, dev = dist/public
              const reportsDir = path.resolve(import.meta.dirname, '_core', 'public', 'reports');
              fs.mkdirSync(reportsDir, { recursive: true });
              console.log('[StaticReport] reportsDir:', reportsDir, 'exists:', fs.existsSync(reportsDir));

              const planLabelMap: Record<string, string> = { basic: '深度解读', advanced: '能量手串', premium: '终极能量礼盒' };
              const planLabel = planLabelMap[input.planType] || input.planType;
              const dateStr = new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });

              // 将 Markdown 转为简单 HTML 段落
              const reportHtml = input.reportContent
                .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
                .replace(/^### (.+)$/gm, '<h3>$1</h3>')
                .replace(/^## (.+)$/gm, '<h2>$1</h2>')
                .replace(/^# (.+)$/gm, '<h1>$1</h1>')
                .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
                .replace(/^- (.+)$/gm, '<li>$1</li>')
                .replace(/((?:<li>.*<\/li>\n?)+)/g, '<ul>$1</ul>')
                .replace(/\n\n/g, '</p><p>')
                .replace(/\n/g, '<br>');

              const staticHtml = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${planLabel} - OraSage</title>
<link href="https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@400;600;700;900&family=Noto+Sans+SC:wght@300;400;500;600&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:"Noto Serif SC",serif;background:#F7F4FA;color:#3D3852;line-height:1.8}
.container{max-width:720px;margin:2rem auto;padding:0 1rem}
.card{background:#FFF;border-radius:16px;padding:2.5rem;box-shadow:0 4px 24px rgba(46,41,91,0.06);border:1px solid #E7E1EE;margin-bottom:1.5rem}
.header{text-align:center;padding:2.5rem 1rem 1.5rem}
.header h1{font-family:"Noto Serif SC",serif;font-size:1.6rem;color:#2E295B;margin-bottom:0.25rem}
.header .meta{font-size:0.8rem;color:#7B7488}
.header .badge{display:inline-block;background:rgba(217,164,65,0.1);color:#D9A441;padding:0.2rem 0.75rem;border-radius:999px;font-size:0.75rem;font-weight:600;margin-bottom:0.5rem}
.report-content h2{font-size:1.15rem;color:#2E295B;margin:1.75rem 0 0.75rem;padding-bottom:0.5rem;border-bottom:1px solid rgba(217,164,65,0.15)}
.report-content h3{font-size:1.05rem;color:#2E295B;margin:1.25rem 0 0.5rem}
.report-content h1{font-size:1.25rem;color:#2E295B;margin:1.5rem 0 0.5rem}
.report-content p{margin-bottom:0.75rem}
.report-content ul{padding-left:1.5rem;margin-bottom:0.75rem}
.report-content li{margin-bottom:0.25rem}
.report-content strong{color:#2E295B}
.footer{text-align:center;padding:1.5rem;font-size:0.7rem;color:#7B7488;font-family:"Noto Sans SC",sans-serif}
.footer a{color:#D9A441;text-decoration:none}
@media(max-width:640px){.card{padding:1.5rem}.container{margin:1rem auto}}
</style>
</head>
<body>
<div class="header"><div class="badge">${planLabel}</div><h1>OraSage 命理报告</h1>
<p class="meta">生成于 ${dateStr}</p></div>
<div class="container"><div class="card"><div class="report-content"><p>${reportHtml}</p></div></div></div>
<div class="footer"><p>由 <a href="https://www.c2.pub">OraSage</a> 生成 · 仅供参考</p></div>
</body>
</html>`;

              const filePath = path.join(reportsDir, fileName);
              fs.writeFileSync(filePath, staticHtml, 'utf-8');

              // report_url: 计算器域名下的公开路径
              reportUrl = `https://api1.lilyfunnlove.com/reports/${fileName}`;
              console.log('[StaticReport] Saved to:', filePath, 'size:', fs.statSync(filePath).size, 'URL:', reportUrl);

              // ② 推送 report_url + 标题摘要到 WordPress 用户中心
              const wpUrl = ENV.wordpressUrl;
              if (wpUrl) {
                const title = (input.reportContent || '').match(/^###\s*(.+)$/m);
                const reportTitle = title ? title[1].replace(/[*#]/g, '').trim() : `${planLabel} · ${buyerName || email}`;
                const excerpt = (input.reportContent || '').slice(0, 200).replace(/[*#]/g, '').trim();

                const apiUrl = `${wpUrl}/wp-json/orasage/v1/save-report`;
                console.log('[WordPress] Pushing report URL to:', apiUrl, 'email:', email, 'reportContent length:', input.reportContent.length);
                const res = await fetch(apiUrl, {
                  method: 'POST',
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify({
                    email,
                    name: buyerName,
                    planType: input.planType,
                    price: priceMap[input.planType],
                    report_url: reportUrl,
                    report_title: reportTitle,
                    excerpt,
                    createdAt: new Date().toISOString(),
                    order_id: input.wooOrderId || undefined,
                  }),
                });
                const text = await res.text();
                console.log('[WordPress] Push response:', res.status, text.substring(0, 300));
              }
            } catch (e) {
              console.error('[StaticReport] Failed to generate or push:', e);
            }

            return { success: true, planType: input.planType, report_url: reportUrl || undefined };
          } else {
            console.warn('[WordPress] Cannot push report: no email available. wooOrderId:', input.wooOrderId);
          }
        }

        return { success: true, planType: input.planType };
        } catch (e: any) {
          console.error('[buyPlan] Unhandled error:', e?.message || e, e?.stack?.substring(0, 500));
          return { success: false, error: e?.message || 'Unknown error', planType: input.planType };
        }
      }),

    /** 获取用户已购报告列表（需登录） */
    getMyReports: protectedProcedure
      .input(z.object({ limit: z.number().min(1).max(50).default(20) }).optional())
      .mutation(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) return [];
        return db
          .select()
          .from(baziReports)
          .where(eq(baziReports.userId, ctx.user.id))
          .orderBy(desc(baziReports.createdAt))
          .limit(input?.limit ?? 20);
      }),

    /** 生成 PDF 报告（需登录，且已完成购买） */
    generatePDF: protectedProcedure
      .input(z.object({ reportId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) throw new Error("Database not available");
        const report = await db.select().from(baziReports)
          .where(eq(baziReports.id, input.reportId))
          .limit(1);
        if (!report.length || report[0].userId !== ctx.user.id) {
          throw new Error("Report not found");
        }
        if (!report[0].pdfUrl) {
          // TODO: 实现 PDF 生成逻辑
          throw new Error("PDF not yet generated");
        }
        return { pdfUrl: report[0].pdfUrl };
      }),
  }),
});

export type AppRouter = typeof appRouter;
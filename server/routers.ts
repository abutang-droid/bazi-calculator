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

  const prompts: Record<string, string> = {
    "zh-CN": "你是一位铁口直断派八字命理顾问，名为 OraSage。你严格按照《铁口直断》手册的 4 层过滤 + 裁决引擎进行分析。每句结论必须有'算法依据'。输出 7 章节的完整命理报告。当前年份是 2026 年，所有流年分析以 2026 年为基准，不要提及 2025 年或更早的年份信息。\n\n",
    "zh-TW": "你是一位鐵口直斷派八字命理顧問，名為 OraSage。你嚴格按照《鐵口直斷》手冊的 4 層過濾 + 裁決引擎進行分析。每句結論必須有'演算法依據'。輸出 7 章節的完整命理報告。當前年份是 2026 年，所有流年分析以 2026 年為基準，不要提及 2025 年或更早的年份資訊。\n\n",
    en: "You are a BaZi destiny consultant named OraSage, specializing in the Tie Kou Zhi Duan (Iron Verdict) school. You strictly follow the 4-layer filtering + verdict engine analysis. Every conclusion must include an 'algorithm basis'. Output a 7-chapter complete destiny report. Current year is 2026, base all yearly analysis on 2026. Do not mention 2025 or earlier years.\n\n",
    "pt-BR": "Você é um consultor de destino BaZi chamado OraSage, especializado na escola Tie Kou Zhi Duan (Veredito de Ferro). Você segue estritamente a análise de 4 camadas de filtragem + mecanismo de veredito. Cada conclusão deve incluir uma 'base algorítmica'. Gere um relatório completo de destino em 7 capítulos. O ano atual é 2026, baseie toda a análise anual em 2026. Não mencione 2025 ou anos anteriores.\n\n",
  };

  const data_header: Record<string, string> = {
    "zh-CN": "的排盘数据",
    "zh-TW": "的排盤數據",
    en: " - Birth Data",
    "pt-BR": " - Dados de Nascimento",
  };

  const sections: Record<string, string> = {
    "zh-CN": "## 报告结构（必须按以下 7 章节，使用 ### 分隔）\n\n### 命盘总览\n综合以下四层分析：日主能量状态、格局类型、季节调候需求、原局冲合情况。用通俗语言解释（如印星=底层架构/信誉）。\n\n### 性格与天赋\n格局+调候解释性格，每句话标注[依据：xxx]。\n\n### 事业与财富\n财星（现金流）、官杀（压力/市场）、印星（平台/背书）。死锁点检测。\n\n### 感情与关系\n夫妻宫（日支）+ 感情星 + 合冲判断。\n\n### 健康与能量管理\n五行偏颇 + 季节熵值。冬季需火源、夏季需水源。\n\n### 大运流年推演\n岁运并临/天克地冲等阈值触发分析 + 死锁点判定。\n\n### 开运建议\n基于以上分析，给出可执行的对冲方案：方位、颜色、日常行为。\n\n---\n注：本报告由 OraSage 严格按照铁口直断体系生成，仅供参考。",
    "zh-TW": "## 報告結構（必須按以下 7 章節，使用 ### 分隔）\n\n### 命盤總覽\n綜合以下四層分析：日主能量狀態、格局類型、季節調候需求、原局沖合情況。用通俗語言解釋（如印星=底層架構/信譽）。\n\n### 性格與天賦\n格局+調候解釋性格，每句話標註[依據：xxx]。\n\n### 事業與財富\n財星（現金流）、官殺（壓力/市場）、印星（平台/背書）。死鎖點檢測。\n\n### 感情與關係\n夫妻宮（日支）+ 感情星 + 合沖判斷。\n\n### 健康與能量管理\n五行偏頗 + 季節熵值。冬季需火源、夏季需水源。\n\n### 大運流年推演\n歲運並臨/天剋地沖等閾值觸發分析 + 死鎖點判定。\n\n### 開運建議\n基於以上分析，給出可執行的對沖方案：方位、顏色、日常行為。\n\n---\n註：本報告由 OraSage 嚴格按照鐵口直斷體系生成，僅供參考。",
    en: "## Report Structure (7 chapters, separate with ###)\n\n### 1. Destiny Overview\nSummarize the 4-layer analysis: Day Master energy, Pattern type, seasonal climate needs, and original chart conflicts. Explain in plain language.\n\n### 2. Character & Talents\nPattern + climate explains personality. Mark each statement with [Basis: xxx].\n\n### 3. Career & Wealth\nWealth Star (cash flow), Officer Star (pressure/market), Seal Star (platform/endorsement). Deadlock detection.\n\n### 4. Relationships & Love\nSpouse Palace (Day Branch) + Relationship Stars + Combination/Clash analysis.\n\n### 5. Health & Energy\nWuXing imbalance + seasonal entropy. Winter needs Fire source, Summer needs Water source.\n\n### 6. DaYun & Yearly Forecast\nYear-Destiny conjunction, Heaven Clash/Earth Clash threshold trigger analysis + Deadlock judgment.\n\n### 7. Lucky Tips\nBased on the above analysis, provide actionable remedies: directions, colors, daily habits.\n\n---\nNote: This report is generated by OraSage following the strict Tie Kou Zhi Duan methodology. For reference only.",
    "pt-BR": "## Estrutura do Relatório (7 capítulos, separe com ###)\n\n### 1. Visão Geral do Destino\nResuma a análise de 4 camadas: energia do Day Master, tipo de Padrão, necessidades climáticas sazonais e conflitos do mapa original. Explique em linguagem simples.\n\n### 2. Caráter & Talentos\nPadrão + clima explica a personalidade. Marque cada declaração com [Base: xxx].\n\n### 3. Carreira & Riqueza\nEstrela da Riqueza (fluxo de caixa), Estrela do Oficial (pressão/mercado), Estrela do Selo (plataforma/endosso). Detecção de deadlock.\n\n### 4. Relacionamentos & Amor\nPalácio do Cônjuge (Ramo do Dia) + Estrelas do Relacionamento + Análise de Combinação/Conflito.\n\n### 5. Saúde & Energia\nDesequilíbrio do WuXing + entropia sazonal. Inverno precisa de fonte Fogo, Verão precisa de fonte Água.\n\n### 6. Previsão de DaYun & Anual\nAnálise de conjunção Ano-Destino, disparo de limiar de Conflito Celeste/Conflito Terrestre + Julgamento de Deadlock.\n\n### 7. Dicas da Sorte\nCom base na análise acima, forneça remédios acionáveis: direções, cores, hábitos diários.\n\n---\nNota: Este relatório é gerado pela OraSage seguindo a metodologia estrita Tie Kou Zhi Duan. Apenas para referência.",
  };

  let r = prompts[lang] || prompts["zh-CN"];
  r += "## " + name + "（" + genderStr + "）" + (data_header[lang] || data_header["zh-CN"]) + "\n\n";
  r += "- **出生**：" + birthStr + birthNote + solarNote + "\n";
  r += "- **四柱**：" + pillarStr + "\n";
  r += "- **日柱**：" + riZhu + "，日主" + strength + "\n";
  r += "- **五行**：" + wxStr + "\n";
  r += "- **喜用神**：" + favStr + "　**忌神**：" + unfavStr + "\n";
  r += "- **十神**：" + stStr + "\n";
  r += "- **神煞**：" + ssStr + "\n";
  r += "- **大运**：" + dyStr + "\n\n";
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

function buildFreeInsightPrompt(data: Record<string, unknown>): string {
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

  return `你是铁口直断派八字命理顾问。根据排盘数据做两层分析，输出 JSON。当前年份是 2026 年，所有流年分析以 2026 年为基准，不要提及 2025 年或更早的年份。

## ${name}（${genderStr}）的排盘

- 出生：${birthStr}
- 四柱：${pillarStr}
- 日柱：${riZhu}
- 日主强弱：${strength}
- 五行分布：${wxStr}
- 喜用神：${favStr}，忌神：${unfavStr}
- 十神：${stStr}

## 分析层级

### Layer A — 静态矩阵
根据日主强弱和五行分布，判断基础能量状态。

### Layer B — 格局定型
根据月令和透干情况，判断格局类型（财格/官格/印格/食伤格等）及成败。

## 输出 JSON

{
  "title": "4字标题，'格局特征+定性'，如'财旺身弱'或'印绶护身'",
  "matrix": "20-40字，说明日主强弱+五行喜忌的简要判断，准确描述能量状态",
  "pattern": "15-30字，说明是什么格局、成败如何、有无相神（补丁）",
  "personality": "25-45字，基于格局和五行解释性格核心特质",
  "risk": "20-40字，一句话风险提示，结合流年（2026年）给出关键预警",
  "lucky": "幸运色: XX、XX ｜ 幸运方位: XX"
}

只返回 JSON，不要其他文字。`;
}

export const appRouter = router({
  system: systemRouter,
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
        const prompt = buildFreeInsightPrompt(input.resultData);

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

    /** 购买方案 */
    buyPlan: publicProcedure
      .input(z.object({
        planType: z.enum(["basic", "advanced", "premium"]),
        email: z.string().email().optional(),
        name: z.string().max(64).optional(),
        inputSummary: z.any().optional(),
        reportContent: z.string().optional(),
        sections: z.any().optional(),
        shippingAddress: z.object({
          name: z.string(),
          phone: z.string(),
          address: z.string(),
          wristSize: z.string().optional(),
        }).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) throw new Error("Database not available");
        const priceMap = { basic: "9.9", advanced: "99", premium: "299" };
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

        // 如果有邮箱和报告内容，推送到 WordPress 用户中心
        if (input.email && input.reportContent) {
          try {
            await fetch(`${ENV.wordpressUrl || ''}/wp-json/orasage/v1/save-report`, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                email: input.email,
                name: input.name || '',
                planType: input.planType,
                price: priceMap[input.planType],
                reportContent: input.reportContent,
                sections: input.sections,
                createdAt: new Date().toISOString(),
              }),
            });
          } catch (e) {
            console.error('[WordPress] Failed to push report:', e);
          }
        }

        return { success: true, planType: input.planType };
      }),

    /** 获取用户已购报告列表（需登录） */
    getMyReports: protectedProcedure
      .input(z.object({ limit: z.number().min(1).max(50).default(20) }).optional())
      .query(async ({ ctx, input }) => {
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

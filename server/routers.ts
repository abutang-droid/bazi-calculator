import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { saveBaziRecord, getUserBaziRecords, deleteBaziRecord, getDb } from "./db";
import { purchases, baziReports } from "../drizzle/schema";
import { eq, desc } from "drizzle-orm";
import { invokeLLM } from "./_core/llm";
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
      currentLines.push(line);
    }
  }
  // 添加最后一节
  if (currentTitle) {
    sections.push({ title: currentTitle, content: currentLines.join("\n").trim() });
  }
  return sections;
}

// ─── 八字解读 Prompt 构建 ──────────────────────────────────────────────────────

function buildSingleBaziPrompt(data: Record<string, unknown>): string {
  const {
    name, gender, birthStr, riZhu, strength, favorable, unfavorable,
    wuXing, mingLiSummary, daYun, shensha, shiShen, birthCity, trueSolarNote,
    year, month, day, hour,
  } = data as Record<string, unknown>;

  const genderStr = gender === "male" ? "男" : "女";
  const wxObj = wuXing as Record<string, number> | undefined;
  const wxStr = wxObj
    ? Object.entries(wxObj).map(([k, v]) => `${k}${v}`).join("、")
    : "";

  const favArr = Array.isArray(favorable) ? (favorable as string[]).join("、") : "";
  const unfavArr = Array.isArray(unfavorable) ? (unfavorable as string[]).join("、") : "";

  const pillars = [year, month, day, hour] as Array<{ gan: string; zhi: string; naYin?: string } | undefined>;
  const pillarLabels = ["年柱", "月柱", "日柱", "时柱"];
  const pillarStr = pillars
    .map((p, i) => p ? `${pillarLabels[i]}：${p.gan || ''}${p.zhi || ''}（${p.naYin ?? ""}）` : "")
    .filter(Boolean)
    .join("，");

  const dyArr = Array.isArray(daYun) ? (daYun as Array<{ age: number; ganzhi: string; startYear: number }>) : [];
  const dyStr = dyArr.slice(0, 6).map(d => `${d.age}岁起 ${d.ganzhi}（${d.startYear}年）`).join("；");

  const ssObj = shensha as Record<string, string[]> | undefined;
  const ssStr = ssObj
    ? Object.entries(ssObj).filter(([, v]) => v.length > 0).map(([k, v]) => `${k}：${v.join("、")}`).join("；")
    : "";

  const stObj = shiShen as Record<string, string> | undefined;
  const stStr = stObj ? Object.entries(stObj).map(([k, v]) => `${k}→${v}`).join("、") : "";

  const summaryObj = mingLiSummary as Record<string, string> | undefined;

  return `你是一位融合传统命理与现代心理学的东方神秘学顾问，擅长将八字命理转化为温暖、有洞察力的人生指引。

请根据以下八字排盘数据，为${name}（${genderStr}）撰写一份**个性化 AI 解读报告**。

## 排盘数据

- **姓名**：${name}（${genderStr}）
- **出生信息**：${birthStr}${birthCity ? `，出生地：${birthCity}` : ""}${trueSolarNote ? `（${trueSolarNote}）` : ""}
- **四柱**：${pillarStr}
- **日柱**：${riZhu}
- **日主强弱**：${strength}
- **五行分布**：${wxStr}
- **喜用神**：${favArr}
- **忌神**：${unfavArr}
- **十神**：${stStr}
- **神煞**：${ssStr}
- **大运**：${dyStr}
${summaryObj?.overview ? `- **命理概述**：${summaryObj.overview}` : ""}
${summaryObj?.character ? `- **性格特质**：${summaryObj.character}` : ""}
${summaryObj?.career ? `- **事业方向**：${summaryObj.career}` : ""}
${summaryObj?.relationship ? `- **感情婚姻**：${summaryObj.relationship}` : ""}
${summaryObj?.wealth ? `- **财运格局**：${summaryObj.wealth}` : ""}
${summaryObj?.health ? `- **健康提示**：${summaryObj.health}` : ""}

## 报告要求

请按以下结构撰写，语言温暖、有深度，避免机械罗列，结合现代心理学视角给出实用建议：

### 命盘总览
用 2-3 段话描述整体命局特点，日主的能量状态，以及这个人的核心生命主题。

### 性格与天赋
从日柱、十神、五行分布解读性格底色、核心优势与潜在挑战。

### 事业与财富
结合喜用神、大运走势，分析适合的发展方向、财富模式与当前大运机遇。

### 感情与关系
从夫妻宫、感情星解读感情模式、关系中的需求与成长方向。

### 健康与能量管理
根据五行偏颇，给出身体关注重点与日常调养建议。

### 近期大运指引
结合当前所走大运，给出未来 3-5 年的重点方向与行动建议。

### 给${name}的一句话
用一句富有诗意且充满力量的话，总结这个命盘的核心启示。

---
*注：本报告结合传统命理与现代心理学，仅供参考，不构成任何决策依据。*`;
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

  return `你是专业八字命理顾问，为用户生成简短的命理解读。根据排盘数据，输出 JSON 格式的 6 个字段（不要用JSON代码块包住，直接返回纯JSON）。

## ${name}（${genderStr}）的排盘

- 出生：${birthStr}
- 四柱：${pillarStr}
- 日柱：${riZhu}
- 日主强弱：${strength}
- 五行分布：${wxStr}
- 喜用神：${favStr}，忌神：${unfavStr}
- 十神：${stStr}

## JSON 字段说明

{
  "title": "四字标题，格式为'比喻+性格特质'，如'参天大树正直仁德'",
  "traits": "30-60字性格描述，紧扣本命五行和十神，结合身强身弱特点",
  "career": "30-50字职业建议，根据喜用神推荐行业方向",
  "partner": "30-50字合作/伴侣建议，根据五行生克推荐匹配类型",
  "risk": "30-50字风险提示，结合五行偏颇和当前流年（2026年）给出建议",
  "lucky": "20-30字幸运提示，格式'幸运色: XX、XX ｜ 幸运方位: XX'"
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
        resultData: z.record(z.string(), z.unknown()),
      }))
      .mutation(async ({ input }) => {
        const prompt = input.type === "single"
          ? buildSingleBaziPrompt(input.resultData)
          : buildDoubleBaziPrompt(input.resultData);

        const response = await invokeLLM({
          messages: [
            {
              role: "system",
              content: "你是一位深具智慧的专业东方命理顾问，名字叫OraSage。你融合了传统八字命理与现代生活心理学，以温暖而有洞察力的方式为用户提供个性化的命理解读。请用中文撰写，语言流畅优美，注重情感共鸣与实用价值，避免使用'AI'、'人工智能'等词汇，以'我们'或'OraSage'自称。",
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
        resultData: z.record(z.string(), z.unknown()),
      }))
      .mutation(async ({ input }) => {
        const prompt = buildFreeInsightPrompt(input.resultData);
        const response = await invokeLLM({
          messages: [
            { role: "system", content: "你是一位深具智慧的专业东方命理顾问。根据用户的实际排盘数据，生成个性化的简短命理解读。只返回 JSON，不要 markdown 代码块。" },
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
          shippingAddress: input.shippingAddress ?? null,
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

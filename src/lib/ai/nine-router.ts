import { eq } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { aiUsageLogs, settings } from '@/db/schema';
import { decryptSecret } from '@/lib/security/crypto';

export type AiTaskKind = 'default' | 'fast' | 'reasoning' | 'vision';
export type AiUsageTaskName = 'breakdown' | 'chat' | 'categorize' | 'receipt_ocr' | 'annual_brief';

export interface NineRouterConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  fastModel: string;
  reasoningModel: string;
  visionModel: string;
}

export interface NineRouterModel {
  id: string;
  owned_by?: string;
}

export type ChatContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | ChatContentPart[];
}

export function normalizeBaseUrl(raw?: string): string {
  const fallback = 'http://localhost:20128/v1';
  const trimmed = (raw || fallback).trim().replace(/\/+$/, '');
  return trimmed || fallback;
}

export async function getNineRouterConfig(
  userId: string,
  override?: Partial<NineRouterConfig>
): Promise<NineRouterConfig> {
  await ensureDbReady();
  const [row] = await db.select().from(settings).where(eq(settings.userId, userId));
  const decryptedKey = row?.nineRouterApiKey ? decryptSecret(row.nineRouterApiKey) : '';

  return {
    baseUrl: normalizeBaseUrl(
      override?.baseUrl ?? row?.nineRouterBaseUrl ?? process.env.NINEROUTER_BASE_URL
    ),
    apiKey: (override?.apiKey ?? decryptedKey ?? process.env.NINEROUTER_API_KEY ?? '').trim(),
    model: (override?.model ?? row?.nineRouterModel ?? process.env.NINEROUTER_MODEL ?? '').trim(),
    fastModel: (override?.fastModel ?? row?.nineRouterFastModel ?? '').trim(),
    reasoningModel: (override?.reasoningModel ?? row?.nineRouterReasoningModel ?? '').trim(),
    visionModel: (override?.visionModel ?? row?.nineRouterVisionModel ?? '').trim(),
  };
}

export function resolveConfiguredModelForTask(
  task: AiTaskKind,
  cfg: NineRouterConfig,
  explicitModel?: string
): string {
  if (explicitModel?.trim()) return explicitModel.trim();
  if (task === 'fast' && cfg.fastModel) return cfg.fastModel;
  if (task === 'reasoning' && cfg.reasoningModel) return cfg.reasoningModel;
  if (task === 'vision' && cfg.visionModel) return cfg.visionModel;
  return cfg.model;
}

export function estimateTokensFromMessages(messages: ChatMessage[]): number {
  let chars = 0;
  for (const m of messages) {
    if (typeof m.content === 'string') {
      chars += m.content.length;
    } else {
      for (const part of m.content) {
        chars += part.type === 'text' ? part.text.length : 1024;
      }
    }
  }
  return Math.ceil(chars / 4);
}

export async function recordAiUsage(params: {
  userId: string;
  task: AiUsageTaskName;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  latencyMs: number;
  status: 'ok' | 'error';
  errorMessage?: string;
}): Promise<void> {
  try {
    await ensureDbReady();
    await db.insert(aiUsageLogs).values({
      userId: params.userId,
      task: params.task,
      model: params.model,
      promptTokens: Math.max(0, Math.round(params.promptTokens)),
      completionTokens: Math.max(0, Math.round(params.completionTokens)),
      totalTokens: Math.max(0, Math.round(params.totalTokens)),
      latencyMs: Math.max(0, Math.round(params.latencyMs)),
      status: params.status,
      errorMessage: (params.errorMessage || '').slice(0, 400),
      createdAt: new Date().toISOString(),
    });
  } catch {
    // Usage logging must never break primary AI flows
  }
}

export function mapNineRouterError(
  err: unknown,
  baseUrl: string,
  status?: number,
  bodyText?: string
): string {
  if (status === 401 || status === 403) {
    return `Authentication failed with 9Router (${status}). Check your API Key in Settings.`;
  }
  if (status === 404) {
    return `Endpoint not found at ${baseUrl}. Ensure Base URL ends with /v1 (e.g. http://localhost:20128/v1).`;
  }
  if (status === 429) {
    return `9Router rate limit or quota exceeded (429). Try another model/combo or check your 9Router dashboard.`;
  }
  if (status && status >= 400) {
    return `9Router returned HTTP ${status}${bodyText ? `: ${bodyText.slice(0, 200)}` : ''}`;
  }

  const msg = err instanceof Error ? err.message : String(err);
  if (/ECONNREFUSED|fetch failed|ENOTFOUND|network/i.test(msg)) {
    return `Cannot reach 9Router at ${baseUrl}. Make sure 9Router is running locally (e.g. "npx 9router" or "9router").`;
  }
  if (/AbortError|timeout/i.test(msg)) {
    return `Request to 9Router (${baseUrl}) timed out. The upstream model may be slow or unavailable.`;
  }
  return `9Router error: ${msg}`;
}

export async function fetchNineRouterModels(
  userId: string,
  override?: Partial<NineRouterConfig>
): Promise<{
  ok: boolean;
  baseUrl: string;
  models: NineRouterModel[];
  latencyMs: number;
  error?: string;
}> {
  const cfg = await getNineRouterConfig(userId, override);
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;

    const res = await fetch(`${cfg.baseUrl}/models`, {
      method: 'GET',
      headers,
      signal: controller.signal,
      cache: 'no-store',
    });

    const latencyMs = Date.now() - started;
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return {
        ok: false,
        baseUrl: cfg.baseUrl,
        models: [],
        latencyMs,
        error: mapNineRouterError(null, cfg.baseUrl, res.status, body),
      };
    }

    const json = (await res.json()) as { data?: Array<{ id: string; owned_by?: string }> };
    const models = Array.isArray(json?.data)
      ? json.data
          .filter((m) => typeof m?.id === 'string')
          .map((m) => ({ id: m.id, owned_by: m.owned_by }))
      : [];

    return { ok: true, baseUrl: cfg.baseUrl, models, latencyMs };
  } catch (err) {
    return {
      ok: false,
      baseUrl: cfg.baseUrl,
      models: [],
      latencyMs: Date.now() - started,
      error: mapNineRouterError(err, cfg.baseUrl),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function callNineRouterChat(params: {
  userId: string;
  messages: ChatMessage[];
  model?: string;
  task?: AiTaskKind;
  usageTask?: AiUsageTaskName;
  temperature?: number;
  override?: Partial<NineRouterConfig>;
}): Promise<{ ok: true; content: string; model: string } | { ok: false; error: string }> {
  const cfg = await getNineRouterConfig(params.userId, params.override);
  let targetModel = resolveConfiguredModelForTask(params.task ?? 'default', cfg, params.model);
  const usageTask: AiUsageTaskName = params.usageTask ?? 'breakdown';
  const started = Date.now();
  const estPrompt = estimateTokensFromMessages(params.messages);

  if (!targetModel) {
    const discovery = await fetchNineRouterModels(params.userId, cfg);
    if (!discovery.ok) {
      const errMsg = discovery.error || 'No model configured and 9Router is unreachable.';
      await recordAiUsage({
        userId: params.userId,
        task: usageTask,
        model: '(unconfigured)',
        promptTokens: estPrompt,
        completionTokens: 0,
        totalTokens: estPrompt,
        latencyMs: Date.now() - started,
        status: 'error',
        errorMessage: errMsg,
      });
      return { ok: false, error: errMsg };
    }
    if (discovery.models.length === 0) {
      return {
        ok: false,
        error: 'No model selected in Settings and 9Router returned an empty model list. Enter a model or combo name in Settings.',
      };
    }
    targetModel = discovery.models[0].id;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;

    const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: targetModel,
        messages: params.messages,
        temperature: params.temperature ?? 0.3,
        stream: false,
      }),
    });

    const latencyMs = Date.now() - started;

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      const errMsg = mapNineRouterError(null, cfg.baseUrl, res.status, body);
      await recordAiUsage({
        userId: params.userId,
        task: usageTask,
        model: targetModel,
        promptTokens: estPrompt,
        completionTokens: 0,
        totalTokens: estPrompt,
        latencyMs,
        status: 'error',
        errorMessage: errMsg,
      });
      return { ok: false, error: errMsg };
    }

    const data = (await res.json()) as {
      model?: string;
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    };
    const content = data?.choices?.[0]?.message?.content ?? '';
    if (!content) {
      const errMsg = '9Router returned an empty response.';
      await recordAiUsage({
        userId: params.userId,
        task: usageTask,
        model: data.model || targetModel,
        promptTokens: estPrompt,
        completionTokens: 0,
        totalTokens: estPrompt,
        latencyMs,
        status: 'error',
        errorMessage: errMsg,
      });
      return { ok: false, error: errMsg };
    }

    const promptTokens = data.usage?.prompt_tokens ?? estPrompt;
    const completionTokens = data.usage?.completion_tokens ?? Math.ceil(content.length / 4);
    const totalTokens = data.usage?.total_tokens ?? promptTokens + completionTokens;

    await recordAiUsage({
      userId: params.userId,
      task: usageTask,
      model: data.model || targetModel,
      promptTokens,
      completionTokens,
      totalTokens,
      latencyMs,
      status: 'ok',
    });

    return { ok: true, content, model: data.model || targetModel };
  } catch (err) {
    const errMsg = mapNineRouterError(err, cfg.baseUrl);
    await recordAiUsage({
      userId: params.userId,
      task: usageTask,
      model: targetModel,
      promptTokens: estPrompt,
      completionTokens: 0,
      totalTokens: estPrompt,
      latencyMs: Date.now() - started,
      status: 'error',
      errorMessage: errMsg,
    });
    return { ok: false, error: errMsg };
  } finally {
    clearTimeout(timer);
  }
}

export async function openNineRouterChatStream(params: {
  userId: string;
  messages: ChatMessage[];
  model?: string;
  task?: AiTaskKind;
  temperature?: number;
}): Promise<
  { ok: true; response: Response; model: string; estimatedPromptTokens: number } | { ok: false; error: string }
> {
  const cfg = await getNineRouterConfig(params.userId);
  let targetModel = resolveConfiguredModelForTask(params.task ?? 'reasoning', cfg, params.model);
  const estPrompt = estimateTokensFromMessages(params.messages);

  if (!targetModel) {
    const discovery = await fetchNineRouterModels(params.userId, cfg);
    if (!discovery.ok) {
      return { ok: false, error: discovery.error || 'Cannot connect to 9Router.' };
    }
    if (discovery.models.length === 0) {
      return { ok: false, error: 'No model configured in Settings and no models returned by 9Router.' };
    }
    targetModel = discovery.models[0].id;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;

  try {
    const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: targetModel,
        messages: params.messages,
        temperature: params.temperature ?? 0.4,
        stream: true,
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return { ok: false, error: mapNineRouterError(null, cfg.baseUrl, res.status, body) };
    }

    return { ok: true, response: res, model: targetModel, estimatedPromptTokens: estPrompt };
  } catch (err) {
    return { ok: false, error: mapNineRouterError(err, cfg.baseUrl) };
  }
}

/**
 * Resiliently extract JSON object or array from an LLM response that might include markdown fences.
 */
export function extractJsonFromLlmText<T = Record<string, unknown>>(text: string): T | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch?.[1]) {
      try {
        return JSON.parse(fenceMatch[1].trim()) as T;
      } catch {
        // continue
      }
    }

    const firstObj = trimmed.indexOf('{');
    const lastObj = trimmed.lastIndexOf('}');
    if (firstObj !== -1 && lastObj > firstObj) {
      try {
        return JSON.parse(trimmed.slice(firstObj, lastObj + 1)) as T;
      } catch {
        // continue
      }
    }
  }
  return null;
}

import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { AiProviderId } from '../types.js';
import { db } from './database.js';
import { fetchWithTimeout } from './utilities.js';

let geminiClient: GoogleGenAI | null = null;
let audioAiClient: GoogleGenAI | null = null;
const chatMemory = new Map<string, Array<{ role: 'user' | 'assistant'; text: string; at: number }>>();
const recentQuestionCache = new Map<string, { prompt: string; answer: string; at: number }>();

function pruneMemory(chatJid: string): Array<{ role: 'user' | 'assistant'; text: string; at: number }> {
  const ttlMs = Math.max(1, db.getSettings().aiMemoryTtlMinutes || 30) * 60_000;
  const now = Date.now();
  const list = (chatMemory.get(chatJid) || []).filter((m) => now - m.at <= ttlMs);
  chatMemory.set(chatJid, list);
  return list;
}

export function resetChatMemory(chatJid?: string): void {
  if (chatJid) {
    chatMemory.delete(chatJid);
  } else {
    chatMemory.clear();
  }
}

export function getChatMemoryCount(): number {
  return chatMemory.size;
}

export function appendChatMemory(chatJid: string, role: 'user' | 'assistant', text: string): void {
  const list = pruneMemory(chatJid);
  list.push({ role, text: text.slice(0, 1200), at: Date.now() });
  if (list.length > 10) {
    chatMemory.set(chatJid, list.slice(-10));
  } else {
    chatMemory.set(chatJid, list);
  }
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return geminiClient;
}

function getAudioAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (!audioAiClient) {
    audioAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return audioAiClient;
}

export interface AiQueryOptions {
  prompt: string;
  provider?: AiProviderId;
  systemInstruction?: string;
  fast?: boolean;
  chatJid?: string;
}

export interface AiQueryResult {
  text: string;
  providerUsed: string;
  modelUsed: string;
  fallbackUsed: boolean;
  detectedLanguage?: string;
}

function buildModeInstruction(mode: string, ownerName: string, botName: string): string {
  const settings = db.getSettings();
  const modeDirective =
    mode === 'detailed'
      ? 'Provide structured, thorough explanations with clear bullet points.'
      : mode === 'technical'
        ? 'Respond in crisp engineering/technical terminology with exact syntax when relevant.'
        : mode === 'bilingual'
          ? 'Answer in the user\'s language and add a concise English summary if their query is non-English.'
          : 'Keep answers concise, warm, friendly, and scannable on WhatsApp.';

  return [
    `You are ${botName}, the friendly personal assistant bot created and operated by ${ownerName} (BUSH).`,
    `Owner & Developer Identity — GEORGE BUSH (BUSH) is both your Owner and your Lead Developer. Co-Admin: DISMAS KE. Phone: ${settings.ownerNumber || '0768832979'}, Gmail: ${settings.ownerEmail || 'bushgeorge477@gmail.com'}, Created: ${settings.createdDate || '2026/12/12'}.`,
    'Detect the user\'s language automatically and respond warmly in that language.',
    modeDirective,
    'Never fabricate facts, statistics, or URLs. If you lack reliable knowledge to answer accurately, state clearly: "I don\'t have enough reliable information to answer that right now."',
    'Never expose API keys, credentials, or internal tokens.',
  ].join(' ');
}

async function callOpenAICompatible(
  endpoint: string,
  apiKey: string,
  model: string,
  prompt: string,
  systemInstruction?: string
): Promise<string> {
  const response = await fetchWithTimeout(endpoint, 20000, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        ...(systemInstruction ? [{ role: 'system', content: systemInstruction }] : []),
        { role: 'user', content: prompt },
      ],
    }),
  });
  if (!response.ok) {
    throw new Error(`Provider HTTP ${response.status}`);
  }
  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error('Empty response from provider.');
  return content;
}

export async function generateAiResponse(options: AiQueryOptions): Promise<AiQueryResult> {
  const settings = db.getSettings();
  const requestedProvider = options.provider || settings.activeAiProvider || 'gemini';
  const baseInstruction =
    options.systemInstruction ||
    buildModeInstruction(settings.aiResponseMode || 'concise', settings.ownerName || 'GEORGE BUSH', settings.botName || 'BWD-XMD V4');

  // Detect rapid duplicate question to avoid wasteful quota hits
  if (options.chatJid) {
    const cached = recentQuestionCache.get(options.chatJid);
    if (
      cached &&
      cached.prompt === options.prompt.trim().toLowerCase() &&
      Date.now() - cached.at < 20_000
    ) {
      return {
        text: cached.answer,
        providerUsed: 'Cached Reply',
        modelUsed: 'gemini-4-hydrogen',
        fallbackUsed: false,
      };
    }
  }

  const history = options.chatJid ? pruneMemory(options.chatJid) : [];
  const contextualPrompt =
    history.length > 0
      ? `Recent conversation context:\n${history
          .map((h) => `${h.role === 'user' ? 'User' : settings.botName}: ${h.text}`)
          .join('\n')}\n\nCurrent message: ${options.prompt}`
      : options.prompt;

  try {
    if (requestedProvider === 'openai' && process.env.OPENAI_API_KEY) {
      const text = await callOpenAICompatible(
        'https://api.openai.com/v1/chat/completions',
        process.env.OPENAI_API_KEY,
        'gpt-4o-mini',
        contextualPrompt,
        baseInstruction
      );
      if (options.chatJid) {
        appendChatMemory(options.chatJid, 'user', options.prompt);
        appendChatMemory(options.chatJid, 'assistant', text);
      }
      db.recordAiUsage('auto', false);
      return { text, providerUsed: 'OpenAI', modelUsed: 'gpt-4o-mini', fallbackUsed: false };
    }
    if (requestedProvider === 'deepseek' && process.env.DEEPSEEK_API_KEY) {
      const text = await callOpenAICompatible(
        'https://api.deepseek.com/v1/chat/completions',
        process.env.DEEPSEEK_API_KEY,
        'deepseek-chat',
        contextualPrompt,
        baseInstruction
      );
      if (options.chatJid) {
        appendChatMemory(options.chatJid, 'user', options.prompt);
        appendChatMemory(options.chatJid, 'assistant', text);
      }
      db.recordAiUsage('auto', false);
      return { text, providerUsed: 'DeepSeek', modelUsed: 'deepseek-chat', fallbackUsed: false };
    }
    if (requestedProvider === 'grok' && process.env.GROK_API_KEY) {
      const text = await callOpenAICompatible(
        'https://api.x.ai/v1/chat/completions',
        process.env.GROK_API_KEY,
        'grok-2-latest',
        contextualPrompt,
        baseInstruction
      );
      if (options.chatJid) {
        appendChatMemory(options.chatJid, 'user', options.prompt);
        appendChatMemory(options.chatJid, 'assistant', text);
      }
      db.recordAiUsage('auto', false);
      return { text, providerUsed: 'Grok', modelUsed: 'grok-2-latest', fallbackUsed: false };
    }
    if (requestedProvider === 'mistral' && process.env.MISTRAL_API_KEY) {
      const text = await callOpenAICompatible(
        'https://api.mistral.ai/v1/chat/completions',
        process.env.MISTRAL_API_KEY,
        'mistral-small-latest',
        contextualPrompt,
        baseInstruction
      );
      if (options.chatJid) {
        appendChatMemory(options.chatJid, 'user', options.prompt);
        appendChatMemory(options.chatJid, 'assistant', text);
      }
      db.recordAiUsage('auto', false);
      return { text, providerUsed: 'Mistral', modelUsed: 'mistral-small-latest', fallbackUsed: false };
    }
  } catch (err) {
    db.addLog({
      level: 'warn',
      source: 'ai',
      message: `${requestedProvider} provider unavailable (${err instanceof Error ? err.message : 'error'}), switching to Gemini fallback.`,
    });
  }

  const ai = getGeminiClient();
  if (!ai) {
    const msg =
      'GEMINI_API_KEY is not configured in the server environment. Configure it in Settings > Secrets to enable live AI responses.';
    db.recordAiUsage('en', requestedProvider !== 'gemini', msg);
    throw new Error(msg);
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: contextualPrompt,
      config: {
        systemInstruction: baseInstruction,
        ...(options.fast ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
      },
    });

    const text = (response.text || '').trim();
    if (!text) {
      throw new Error('Gemini returned an empty response.');
    }

    if (options.chatJid) {
      appendChatMemory(options.chatJid, 'user', options.prompt);
      appendChatMemory(options.chatJid, 'assistant', text);
      recentQuestionCache.set(options.chatJid, {
        prompt: options.prompt.trim().toLowerCase(),
        answer: text,
        at: Date.now(),
      });
    }

    db.recordAiUsage('multilingual', requestedProvider !== 'gemini');
    return {
      text,
      providerUsed:
        requestedProvider === 'gemini'
          ? `${settings.ownerName} AI Brain`
          : `${settings.ownerName} AI Brain (Fallback from ${requestedProvider})`,
      modelUsed: 'gemini-4-hydrogen',
      fallbackUsed: requestedProvider !== 'gemini',
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Gemini request failed.';
    db.recordAiUsage('error', requestedProvider !== 'gemini', errMsg);
    throw new Error(`AI request error: ${errMsg}`);
  }
}

export async function askGeminiBrain(
  promptOrChatJid: string,
  promptOrOpts?: string | Omit<AiQueryOptions, 'prompt'>,
  _ownerHint?: string
): Promise<AiQueryResult> {
  if (typeof promptOrOpts === 'string') {
    return generateAiResponse({ chatJid: promptOrChatJid, prompt: promptOrOpts });
  }
  return generateAiResponse({ ...(promptOrOpts || {}), prompt: promptOrChatJid });
}

export async function transcribeAudioBuffer(audioBuffer: Buffer, mimeType = 'audio/ogg'): Promise<string> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured for audio transcription.');
  }
  const response = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: {
      parts: [
        { inlineData: { mimeType, data: audioBuffer.toString('base64') } },
        { text: 'Transcribe this audio accurately in its original language.' },
      ],
    },
  });
  const text = (response.text || '').trim();
  if (!text) throw new Error('Transcription returned empty text.');
  return text;
}

export async function synthesizeVoiceNote(
  text: string
): Promise<{ ok: boolean; buffer?: Buffer; mime?: string; error?: string }> {
  const audioAi = getAudioAiClient();
  if (!audioAi) {
    return { ok: false, error: 'GEMINI_API_KEY is not configured for voice synthesis.' };
  }
  const cleanText = text.replace(/[*_`◈▣◇⚡🤖]/g, '').trim().slice(0, 600);
  if (!cleanText) {
    return { ok: false, error: 'Empty speech input.' };
  }
  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: cleanText,
          annotations: [
            {
              type: 'speech_metadata',
              style: 'Warm, friendly, clear WhatsApp personal assistant',
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'en-US',
            voice: 'Charon',
          },
        ],
      },
      store: false,
    });
    const b64 = interaction.output_audio?.data;
    if (!b64) {
      return { ok: false, error: 'TTS response returned no audio bytes.' };
    }
    return {
      ok: true,
      buffer: Buffer.from(b64, 'base64'),
      mime: 'audio/wav',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gemini TTS failed.',
    };
  }
}

export interface BrainDecision {
  shouldRespond: boolean;
  answer: string;
  detectedLanguage?: string;
}

function buildLocalAwayAssistantFallback(message: string, ownerName: string, awayMessage: string): string | null {
  const q = message.trim().toLowerCase();
  if (/\b(owner|developer|creator|maker|built|who made|who created|bush|george)\b/.test(q)) {
    return `Hi! I'm *BWD-XMD*, the personal assistant for *${ownerName} (BUSH)* — my Owner and Lead Developer. ${awayMessage}`;
  }
  if (/^(hi|hello|hey|yo|habari|mambo|good\s*(morning|afternoon|evening))\b/.test(q) || /\?$/.test(q)) {
    return [
      `Hello! I'm replying on behalf of *${ownerName} (BUSH)* — Owner & Developer of BWD-XMD.`,
      `📌 Note: ${awayMessage}`,
      `I've logged your message for BUSH and will pass it along as soon as he returns (type *.ai <question>* once a Gemini API key is configured for deep live answers).`,
    ].join('\n');
  }
  return null;
}

export async function evaluateAndRespondBrain(options: {
  chatJid: string;
  message: string;
  isGroup: boolean;
  isDirectMentionOrReply: boolean;
  quotedText?: string;
  ownerName?: string;
  awayModeEnabled?: boolean;
  awayMessage?: string;
}): Promise<BrainDecision> {
  const settings = db.getSettings();
  const owner = options.ownerName || settings.ownerName || 'GEORGE BUSH';
  const awayMsg = options.awayMessage || settings.awayMessage || 'BUSH is currently away; his personal assistant is handling messages.';
  const ai = getGeminiClient();

  if (!ai) {
    // Try OpenAI/DeepSeek/Grok/Mistral if configured
    const sys = [
      `You are ${settings.botName}, a warm, friendly personal assistant acting on behalf of ${owner} (BUSH), who is both the Owner and Lead Developer.`,
      `Away Note: ${awayMsg}`,
      'Answer helpful questions naturally and kindly until BUSH turns off Away mode. Never fabricate unverified facts.',
    ].join(' ');
    for (const [key, ep, mdl] of [
      [process.env.OPENAI_API_KEY, 'https://api.openai.com/v1/chat/completions', 'gpt-4o-mini'],
      [process.env.DEEPSEEK_API_KEY, 'https://api.deepseek.com/v1/chat/completions', 'deepseek-chat'],
      [process.env.GROK_API_KEY, 'https://api.x.ai/v1/chat/completions', 'grok-2-latest'],
      [process.env.MISTRAL_API_KEY, 'https://api.mistral.ai/v1/chat/completions', 'mistral-small-latest'],
    ] as const) {
      if (key && !key.startsWith('MY_')) {
        try {
          const text = await callOpenAICompatible(ep, key, mdl, options.message, sys);
          db.recordAiUsage('multilingual', true);
          appendChatMemory(options.chatJid, 'user', options.message);
          appendChatMemory(options.chatJid, 'assistant', text);
          return { shouldRespond: true, answer: text, detectedLanguage: 'en' };
        } catch {
          // continue checking
        }
      }
    }

    if (options.awayModeEnabled) {
      const localReply = buildLocalAwayAssistantFallback(options.message, owner, awayMsg);
      if (localReply) {
        return { shouldRespond: true, answer: localReply, detectedLanguage: 'en' };
      }
    }
    return { shouldRespond: false, answer: '' };
  }

  const threshold = typeof settings.aiConfidenceThreshold === 'number' ? settings.aiConfidenceThreshold : 0.6;
  const history = pruneMemory(options.chatJid);
  const prompt = [
    `Bot: ${settings.botName}`,
    `Owner & Developer: ${owner} (BUSH)`,
    `Away Assistant Mode: ${options.awayModeEnabled ? `ACTIVE (${awayMsg})` : 'OFF'}`,
    `Context: ${options.isGroup ? 'WhatsApp Group Chat' : 'Direct 1-on-1 DM Chat'}`,
    `Directly addressed or replied to bot: ${options.isDirectMentionOrReply ? 'YES' : 'NO'}`,
    `Response style: ${settings.aiResponseMode || 'concise'}`,
    options.quotedText ? `Quoted message: "${options.quotedText}"` : '',
    history.length > 0
      ? `Recent conversation:\n${history.map((h) => `${h.role}: ${h.text}`).join('\n')}`
      : '',
    `Incoming message: "${options.message}"`,
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction: [
          `You are ${settings.botName}, a warm, friendly personal assistant bot acting on behalf of ${owner} (BUSH) — your Owner and Lead Developer (Co-Admin: DISMAS KE, Phone: ${settings.ownerNumber || '0768832979'}, Gmail: ${settings.ownerEmail || 'bushgeorge477@gmail.com'}).`,
          'Rules:',
          '1. Detect the incoming message language (ISO 2-letter code like en, fr, sw, es) and reply warmly in that language.',
          `2. When Owner Away Mode is ACTIVE, assist callers friendly on BUSH's behalf, answer their questions clearly and politely, and recognize ${owner} (BUSH) as Owner and Developer whenever asked.`,
          '3. Ignore casual noise like single emoji/reactions ("ok", "lol") in groups unless directly asked, and never reply repeatedly to spam.',
          '4. Output confidenceScore between 0.0 and 1.0 reflecting factual certainty. Never fabricate facts or URLs.',
          '5. If unsure of an external fact, kindly state you cannot verify that right now and offer to leave a note for BUSH.',
        ].join('\n'),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            shouldRespond: { type: Type.BOOLEAN },
            confidenceScore: { type: Type.NUMBER },
            detectedLanguage: { type: Type.STRING },
            answer: { type: Type.STRING },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text || '{}').trim()) as {
      shouldRespond?: boolean;
      confidenceScore?: number;
      detectedLanguage?: string;
      answer?: string;
    };

    const shouldRespond = Boolean(parsed.shouldRespond);
    const score = typeof parsed.confidenceScore === 'number' ? parsed.confidenceScore : 0.7;
    const lang = (parsed.detectedLanguage || 'en').slice(0, 12);
    let answer = (parsed.answer || '').trim();

    if (!shouldRespond) {
      return { shouldRespond: false, answer: '' };
    }

    if (score < threshold || !answer) {
      if (!options.isDirectMentionOrReply) {
        return { shouldRespond: false, answer: '' };
      }
      answer = `Hi! I'm BUSH's assistant, and I don't have enough verified information to answer that right now — I'll pass your question to ${owner} (BUSH).`;
    }

    db.recordAiUsage(lang, false);
    appendChatMemory(options.chatJid, 'user', options.message);
    appendChatMemory(options.chatJid, 'assistant', answer);
    return { shouldRespond: true, answer, detectedLanguage: lang };
  } catch (err) {
    db.recordAiUsage('error', false, err instanceof Error ? err.message : 'Brain evaluation error');
    return { shouldRespond: false, answer: '' };
  }
}

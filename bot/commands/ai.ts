import { generateAiResponse, resetChatMemory } from '../lib/aiProvider.js';
import { db } from '../lib/database.js';
import type { AiProviderId, BotCommand } from '../types.js';

function createProviderCommand(
  name: string,
  aliases: string[],
  provider: AiProviderId,
  description: string,
  rolePrompt?: string
): BotCommand {
  return {
    name,
    aliases,
    category: 'AI',
    description,
    usage: `.${name} <prompt>`,
    async execute(ctx) {
      const prompt = ctx.rawArgs || ctx.quotedText;
      if (!prompt) {
        return {
          text: `Usage: ${ctx.prefix}${name} <your question or prompt>\nExample: ${ctx.prefix}${name} Explain quantum computing in simple terms`,
          isError: true,
        };
      }
      const res = await generateAiResponse({
        prompt,
        provider,
        systemInstruction: rolePrompt,
        chatJid: ctx.chatJid,
      });
      return {
        text: [
          `◈ *BWD-XMD AI — ${res.providerUsed.toUpperCase()}*`,
          `▣ Model: ${res.modelUsed}`,
          '',
          res.text,
        ].join('\n'),
      };
    },
  };
}

export const aiCommands: BotCommand[] = [
  {
    name: 'ai',
    aliases: ['ask'],
    category: 'AI',
    description: 'Ask the context-aware GEORGE BUSH AI Brain any question.',
    usage: '.ai <question or reply>',
    async execute(ctx) {
      const prompt = ctx.rawArgs || ctx.quotedText;
      if (!prompt) {
        return {
          text: `Usage: ${ctx.prefix}ai <question>\nExample: ${ctx.prefix}ai How do TLS certificates verify domain identity?`,
          isError: true,
        };
      }
      const res = await generateAiResponse({
        prompt,
        provider: 'gemini',
        chatJid: ctx.chatJid,
      });
      return {
        text: [`◈ *${db.getSettings().ownerName} AI BRAIN*`, `▣ Model: ${res.modelUsed}`, '', res.text].join('\n'),
      };
    },
  },
  createProviderCommand('gpt', ['chatgpt'], 'openai', 'Ask GPT / AI assistant any question.'),
  createProviderCommand('gemini', ['bard', 'gem'], 'gemini', 'Query GEORGE BUSH AI Brain directly.'),
  createProviderCommand('deepseek', ['ds'], 'deepseek', 'Deep technical reasoning via DeepSeek / fallback.'),
  createProviderCommand(
    'blackbox',
    ['bb'],
    'blackbox',
    'Code and technical query via Blackbox / fallback.',
    'You are BWD-XMD Code Intelligence built by Owner & Developer GEORGE BUSH (BUSH). Focus on clean, accurate software engineering answers.'
  ),
  createProviderCommand('grok', ['xai'], 'grok', 'Ask Grok AI engine.'),
  createProviderCommand('mistral', ['mixtral'], 'mistral', 'Ask Mistral AI engine.'),
  createProviderCommand('qwen', ['alibaba'], 'qwen', 'Ask Qwen AI engine.'),
  createProviderCommand('claude', ['anthropic'], 'gemini', 'Structured long-form reasoning assistant.'),
  {
    name: 'explain',
    aliases: ['eli5', 'clarify'],
    category: 'AI',
    description: 'Explain any concept, topic, or quoted message clearly.',
    usage: '.explain <topic or reply>',
    async execute(ctx) {
      const input = ctx.rawArgs || ctx.quotedText;
      if (!input) {
        return { text: `Usage: ${ctx.prefix}explain <topic or quoted text>`, isError: true };
      }
      const res = await generateAiResponse({
        prompt: `Explain the following topic clearly with practical examples, without inventing unverified facts:\n\n${input}`,
        provider: 'gemini',
        chatJid: ctx.chatJid,
      });
      return { text: `◈ *BWD-XMD AI EXPLAINER*\n\n${res.text}` };
    },
  },
  {
    name: 'grammar',
    aliases: ['proofread', 'fixgrammar'],
    category: 'AI',
    description: 'Correct grammar, spelling, and clarity of text.',
    usage: '.grammar <text or reply>',
    async execute(ctx) {
      const input = ctx.rawArgs || ctx.quotedText;
      if (!input) {
        return { text: `Usage: ${ctx.prefix}grammar <text or quoted message>`, isError: true };
      }
      const res = await generateAiResponse({
        prompt: `Proofread and correct the grammar, spelling, and punctuation of the following text. Return the corrected version first followed by brief notes on changes:\n\n${input}`,
        provider: 'gemini',
        fast: true,
      });
      return { text: `◈ *BWD-XMD GRAMMAR CHECK*\n\n${res.text}` };
    },
  },
  {
    name: 'code',
    aliases: ['coder', 'codegen'],
    category: 'AI',
    description: 'Generate, refactor, or debug code with BWD-XMD Code Engine.',
    usage: '.code <task or snippet>',
    async execute(ctx) {
      const input = ctx.rawArgs || ctx.quotedText;
      if (!input) {
        return { text: `Usage: ${ctx.prefix}code <programming task or snippet>`, isError: true };
      }
      const res = await generateAiResponse({
        prompt: input,
        provider: 'gemini',
        chatJid: ctx.chatJid,
        systemInstruction:
          'You are BWD-XMD Senior Software Architect built by GEORGE BUSH (BUSH). Provide clean, secure, production-grade code and concise technical explanation.',
      });
      return { text: `◈ *BWD-XMD CODE ENGINE*\n\n${res.text}` };
    },
  },
  {
    name: 'math',
    aliases: ['solve'],
    category: 'AI',
    description: 'Solve arithmetic expressions, algebra, and math word problems.',
    usage: '.math <expression or problem>',
    async execute(ctx) {
      const input = ctx.rawArgs || ctx.quotedText;
      if (!input) {
        return { text: `Usage: ${ctx.prefix}math <expression or math problem>`, isError: true };
      }
      const cleaned = input.replace(/\s+/g, '');
      if (/^[0-9+\-*/().%^]+$/.test(cleaned)) {
        try {
          const jsExpr = cleaned.replace(/\^/g, '**');
          const val = new Function(`"use strict"; return (${jsExpr});`)();
          if (typeof val === 'number' && Number.isFinite(val)) {
            return { text: `◈ *BWD-XMD MATH SOLVER*\n${input} = *${val}*` };
          }
        } catch {
          // fall through to AI solver
        }
      }
      const res = await generateAiResponse({
        prompt: `Solve this math problem step-by-step clearly and verify the final numeric answer:\n\n${input}`,
        provider: 'gemini',
        fast: true,
      });
      return { text: `◈ *BWD-XMD MATH SOLVER*\n\n${res.text}` };
    },
  },
  {
    name: 'translate',
    aliases: ['tl'],
    category: 'AI',
    description: 'Translate text or a quoted reply into any target language.',
    usage: '.translate <language> <text>',
    async execute(ctx) {
      const targetLang = ctx.args[0];
      const text = ctx.args.slice(1).join(' ') || ctx.quotedText;
      if (!targetLang || !text) {
        return {
          text: `Usage: ${ctx.prefix}translate <target_language> <text>\nExample: ${ctx.prefix}translate French Welcome to BWD-XMD`,
          isError: true,
        };
      }
      const res = await generateAiResponse({
        prompt: `Translate the following text accurately into ${targetLang}. Return the clear translation:\n\n${text}`,
        provider: 'gemini',
        fast: true,
      });
      return { text: `◈ *BWD-XMD TRANSLATE (${targetLang.toUpperCase()})*\n\n${res.text}` };
    },
  },
  {
    name: 'analyze',
    aliases: ['analyse', 'inspect'],
    category: 'AI',
    description: 'Deep analytical breakdown of text, code, or concepts.',
    usage: '.analyze <text or reply>',
    async execute(ctx) {
      const input = ctx.rawArgs || ctx.quotedText;
      if (!input) {
        return { text: `Usage: ${ctx.prefix}analyze <text or quoted message>`, isError: true };
      }
      const res = await generateAiResponse({
        prompt: `Perform a structured, insightful analysis of the following input. Highlight key points, strengths, risks, and actionable takeaways:\n\n${input}`,
        provider: 'gemini',
        chatJid: ctx.chatJid,
      });
      return { text: `◈ *BWD-XMD AI ANALYSIS*\n\n${res.text}` };
    },
  },
  {
    name: 'programming',
    aliases: ['dev', 'coding'],
    category: 'AI',
    description: 'Generate, debug, or explain code in any language.',
    usage: '.programming <task or code>',
    async execute(ctx) {
      const input = ctx.rawArgs || ctx.quotedText;
      if (!input) {
        return { text: `Usage: ${ctx.prefix}programming <task or code snippet>`, isError: true };
      }
      const res = await generateAiResponse({
        prompt: input,
        provider: 'gemini',
        chatJid: ctx.chatJid,
        systemInstruction:
          'You are BWD-XMD Senior Software Architect built by GEORGE BUSH (BUSH). Provide clean, production-grade code and concise technical explanation.',
      });
      return { text: `◈ *BWD-XMD CODE ENGINE*\n\n${res.text}` };
    },
  },
  {
    name: 'translate2',
    aliases: ['tr'],
    category: 'AI',
    description: 'Translate text into any target language.',
    usage: '.translate2 <lang> <text>',
    async execute(ctx) {
      const targetLang = ctx.args[0];
      const text = ctx.args.slice(1).join(' ') || ctx.quotedText;
      if (!targetLang || !text) {
        return {
          text: `Usage: ${ctx.prefix}translate2 <target_language> <text>\nExample: ${ctx.prefix}translate2 Spanish Good morning, welcome to BWD-XMD`,
          isError: true,
        };
      }
      const res = await generateAiResponse({
        prompt: `Translate the following text accurately into ${targetLang}. Return the translation clearly and include pronunciation notes only if helpful:\n\n${text}`,
        provider: 'gemini',
        fast: true,
      });
      return { text: `◈ *BWD-XMD TRANSLATOR (${targetLang.toUpperCase()})*\n\n${res.text}` };
    },
  },
  {
    name: 'aiwriter',
    aliases: ['write', 'essay', 'copy'],
    category: 'AI',
    description: 'Compose polished articles, emails, captions, or stories.',
    usage: '.aiwriter <topic or brief>',
    async execute(ctx) {
      const topic = ctx.rawArgs || ctx.quotedText;
      if (!topic) {
        return { text: `Usage: ${ctx.prefix}aiwriter <topic or writing brief>`, isError: true };
      }
      const res = await generateAiResponse({
        prompt: `Write polished, engaging, well-structured content for the following brief:\n\n${topic}`,
        provider: 'gemini',
        chatJid: ctx.chatJid,
      });
      return { text: `◈ *BWD-XMD WRITER*\n\n${res.text}` };
    },
  },
  {
    name: 'summarize',
    aliases: ['tldr', 'sum'],
    category: 'AI',
    description: 'Condense long text into concise bullet points.',
    usage: '.summarize <text or reply>',
    async execute(ctx) {
      const input = ctx.rawArgs || ctx.quotedText;
      if (!input) {
        return { text: `Usage: ${ctx.prefix}summarize <text or reply>`, isError: true };
      }
      const res = await generateAiResponse({
        prompt: `Summarize this text into crisp key bullet points:\n\n${input}`,
        provider: 'gemini',
        fast: true,
      });
      return { text: `◈ *BWD-XMD SUMMARY*\n\n${res.text}` };
    },
  },
  {
    name: 'imagine',
    aliases: ['promptgen', 'artprompt'],
    category: 'AI',
    description: 'Craft a studio-grade visual prompt and neon SVG concept.',
    usage: '.imagine <scene description>',
    async execute(ctx) {
      const scene = ctx.rawArgs;
      if (!scene) {
        return { text: `Usage: ${ctx.prefix}imagine <visual concept>`, isError: true };
      }
      const res = await generateAiResponse({
        prompt: `Expand this concept into a rich cinematic art direction prompt (lighting, lens, palette, composition) in 4 lines:\n\n${scene}`,
        provider: 'gemini',
        fast: true,
      });
      return { text: `◈ *BWD-XMD VISUAL ARCHITECT*\n\n${res.text}` };
    },
  },
  {
    name: 'resetai',
    aliases: ['clearai', 'forget'],
    category: 'AI',
    description: 'Clear BWD-XMD AI short-term conversation memory for the current chat.',
    usage: '.resetai',
    execute(ctx) {
      resetChatMemory(ctx.chatJid);
      return {
        text: '◈ *AI MEMORY RESET*\nConversation context for this chat has been cleared cleanly.',
      };
    },
  },
  {
    name: 'brain',
    aliases: ['aibrain'],
    category: 'AI',
    description: 'Toggle context-aware selective AI Brain responses for natural messages.',
    usage: '.brain <on|off|status>',
    ownerOnly: true,
    execute(ctx) {
      const sub = (ctx.args[0] || 'status').toLowerCase();
      const current = db.getSettings().aiBrainEnabled;
      if (sub === 'status') {
        return {
          text: [
            '◈ *BWD-XMD AI BRAIN STATUS*',
            `▣ Selective Auto-Brain: *${current ? 'ON' : 'OFF'}*`,
            '◇ Answers relevant questions, mentions & replies while ignoring unrelated group chatter.',
          ].join('\n'),
        };
      }
      if (sub !== 'on' && sub !== 'off') {
        return { text: `Usage: ${ctx.prefix}brain <on|off|status>`, isError: true };
      }
      const next = sub === 'on';
      db.updateSettings({ aiBrainEnabled: next });
      return { text: `◈ *${db.getSettings().ownerName} AI BRAIN*\nContext-aware AI Brain is now *${next ? 'ON' : 'OFF'}*.` };
    },
  },
];

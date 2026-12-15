import { fetchWithTimeout } from '../lib/utilities.js';
import type { BotCommand } from '../types.js';

const TRIVIA_BANK = [
  { q: 'Which protocol layer does WhatsApp Multi-Device use for end-to-end encryption?', a: 'Signal Protocol' },
  { q: 'What is the hexadecimal color code for Electric Cyan in PRIDE AI?', a: '#00E5FF' },
  { q: 'Which port is the standard HTTP server port in this Node.js environment?', a: '3000' },
  { q: 'What does JSON stand for?', a: 'JavaScript Object Notation' },
];

const RIDDLES = [
  { q: 'I speak without a mouth and hear without ears. I have no body, but I come alive with wind. What am I?', a: 'An echo' },
  { q: 'The more of this there is, the less you see. What is it?', a: 'Darkness' },
  { q: 'I have keys but no locks, space but no room, and you can enter but never go outside. What am I?', a: 'A keyboard' },
];

const EIGHT_BALL = [
  'It is certain.',
  'Without a doubt.',
  'Outlook looks strong.',
  'Reply hazy, try again.',
  'Ask again later.',
  'My sources say no.',
  'Very doubtful.',
];

const WORDLE_WORDS = ['CYBER', 'PULSE', 'LASER', 'PRIDE', 'NODEJ', 'STACK', 'CLOUD', 'SPARK', 'NEXUS'];
const activeGames = new Map<string, { type: string; secret: string; attempts: number }>();

export const funAndGamesCommands: BotCommand[] = [
  // FUN MENU
  {
    name: 'joke',
    aliases: ['jokes', 'laugh'],
    category: 'FUN',
    description: 'Fetch a clean programming or general joke.',
    usage: '.joke',
    async execute() {
      const res = await fetchWithTimeout('https://official-joke-api.appspot.com/random_joke');
      if (res.ok) {
        const data = (await res.json()) as { setup: string; punchline: string };
        return { text: `◈ *PRIDE AI JOKE*\n${data.setup}\n\n— *${data.punchline}*` };
      }
      return { text: '◈ *PRIDE AI JOKE*\nWhy do programmers prefer dark mode?\n\n— *Because light attracts bugs.*' };
    },
  },
  {
    name: 'fact',
    aliases: ['facts', 'didyouknow'],
    category: 'FUN',
    description: 'Discover an interesting verified science or tech fact.',
    usage: '.fact',
    async execute() {
      const res = await fetchWithTimeout('https://uselessfacts.jsph.pl/api/v2/facts/random?language=en');
      if (res.ok) {
        const data = (await res.json()) as { text: string };
        return { text: `◈ *VERIFIED FACT*\n${data.text}` };
      }
      return { text: '◈ *VERIFIED FACT*\nOctopuses have three hearts and blue copper-based blood.' };
    },
  },
  {
    name: 'compliment',
    aliases: ['praise'],
    category: 'FUN',
    description: 'Send a sharp, encouraging compliment.',
    usage: '.compliment [name]',
    execute(ctx) {
      const name = ctx.rawArgs || ctx.senderName || 'Architect';
      const list = [
        `${name}, your problem-solving energy keeps the entire stack running smoothly.`,
        `${name}, you turn complex systems into effortless experiences.`,
        `${name}, your precision and vision are unmatched.`,
      ];
      return { text: `◈ *COMPLIMENT*\n${list[Math.floor(Math.random() * list.length)]}` };
    },
  },
  {
    name: 'meme',
    aliases: ['memes'],
    category: 'FUN',
    description: 'Fetch a clean trending meme.',
    usage: '.meme',
    async execute() {
      const res = await fetchWithTimeout('https://meme-api.com/gimme');
      if (!res.ok) return { text: 'Meme feed temporarily busy. Try again shortly.', isError: true };
      const data = (await res.json()) as { title: string; url: string; subreddit: string; nsfw?: boolean };
      if (data.nsfw) return { text: 'Filtered NSFW post. Run .meme again for a clean post.' };
      return {
        text: `◈ *MEME FEED (r/${data.subreddit})*\n${data.title}`,
        imageUrl: data.url,
      };
    },
  },
  {
    name: 'quote',
    aliases: ['inspire', 'motivation'],
    category: 'FUN',
    description: 'Receive an inspiring technology or philosophy quote.',
    usage: '.quote',
    execute() {
      const quotes = [
        'Simplicity is prerequisite for reliability. — Edsger W. Dijkstra',
        'The best way to predict the future is to invent it. — Alan Kay',
        'First, solve the problem. Then, write the code. — John Johnson',
      ];
      return { text: `◈ *INSIGHT*\n${quotes[Math.floor(Math.random() * quotes.length)]}` };
    },
  },
  {
    name: 'roast',
    aliases: ['burn'],
    category: 'FUN',
    description: 'Playful, lighthearted tech roast.',
    usage: '.roast [name]',
    execute(ctx) {
      const target = ctx.rawArgs || ctx.senderName || 'friend';
      return { text: `◈ *LIGHTHEARTED ROAST*\n${target}, even an infinite loop resolves faster than your morning coffee routine.` };
    },
  },
  {
    name: 'ship',
    aliases: ['match'],
    category: 'FUN',
    description: 'Calculate playful compatibility score between two names.',
    usage: '.ship <name1> <name2>',
    execute(ctx) {
      const a = ctx.args[0] || ctx.senderName;
      const b = ctx.args[1] || 'PRIDE AI';
      const seed = [...(a + b)].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
      const pct = (seed % 61) + 40;
      return { text: `◈ *COMPATIBILITY MATRIX*\n${a} + ${b} = *${pct}%* sync.` };
    },
  },
  {
    name: 'truth',
    aliases: ['t'],
    category: 'FUN',
    description: 'Draw a random truth prompt.',
    usage: '.truth',
    execute() {
      const items = [
        'What is the most ambitious project you have ever started?',
        'Which app on your phone do you open most often?',
        'What is one skill you secretly want to master this year?',
      ];
      return { text: `◈ *TRUTH*\n${items[Math.floor(Math.random() * items.length)]}` };
    },
  },
  {
    name: 'dare',
    aliases: ['d'],
    category: 'FUN',
    description: 'Draw a fun challenge prompt.',
    usage: '.dare',
    execute() {
      const items = [
        'Send a voice note saying "PRIDE AI online" in your best announcer voice.',
        'Share the last photo in your camera roll with a 3-word caption.',
        'Type your next message without using the letter "e".',
      ];
      return { text: `◈ *DARE*\n${items[Math.floor(Math.random() * items.length)]}` };
    },
  },
  {
    name: '8ball',
    aliases: ['magic8', 'ask8'],
    category: 'FUN',
    description: 'Ask the digital oracle a yes/no question.',
    usage: '.8ball <question>',
    execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}8ball <yes/no question>`, isError: true };
      const answer = EIGHT_BALL[Math.floor(Math.random() * EIGHT_BALL.length)];
      return { text: `◈ *ORACLE 8-BALL*\nQ: ${ctx.rawArgs}\nA: *${answer}*` };
    },
  },

  // GAMES MENU
  {
    name: 'trivia',
    aliases: ['quiz'],
    category: 'GAMES',
    description: 'Play a quick tech & science trivia round.',
    usage: '.trivia [answer]',
    execute(ctx) {
      const key = `${ctx.sender}:trivia`;
      const active = activeGames.get(key);
      if (ctx.rawArgs && active) {
        const correct = ctx.rawArgs.toLowerCase().includes(active.secret.toLowerCase());
        activeGames.delete(key);
        return {
          text: correct
            ? `◈ *TRIVIA CORRECT!*\nAnswer: *${active.secret}*`
            : `◈ *TRIVIA RESULT*\nNot quite! Correct answer: *${active.secret}*`,
        };
      }
      const item = TRIVIA_BANK[Math.floor(Math.random() * TRIVIA_BANK.length)];
      activeGames.set(key, { type: 'trivia', secret: item.a, attempts: 0 });
      return {
        text: `◈ *TRIVIA CHALLENGE*\n${item.q}\n\nReply with: ${ctx.prefix}trivia <your answer>`,
      };
    },
  },
  {
    name: 'riddle',
    aliases: ['riddles'],
    category: 'GAMES',
    description: 'Solve a classic riddle.',
    usage: '.riddle [guess]',
    execute(ctx) {
      const key = `${ctx.sender}:riddle`;
      const active = activeGames.get(key);
      if (ctx.rawArgs && active) {
        const ok = active.secret.toLowerCase().includes(ctx.rawArgs.toLowerCase());
        activeGames.delete(key);
        return {
          text: ok
            ? `◈ *RIDDLE SOLVED!*\nAnswer: *${active.secret}*`
            : `◈ *RIDDLE ANSWER*\nAnswer: *${active.secret}*`,
        };
      }
      const item = RIDDLES[Math.floor(Math.random() * RIDDLES.length)];
      activeGames.set(key, { type: 'riddle', secret: item.a, attempts: 0 });
      return { text: `◈ *RIDDLE*\n${item.q}\n\nAnswer using: ${ctx.prefix}riddle <guess>` };
    },
  },
  {
    name: 'wordle',
    aliases: ['word'],
    category: 'GAMES',
    description: 'Play 5-letter Wordle right in chat.',
    usage: '.wordle <5-letter-guess>',
    execute(ctx) {
      const key = `${ctx.sender}:wordle`;
      let game = activeGames.get(key);
      if (!game) {
        const secret = WORDLE_WORDS[Math.floor(Math.random() * WORDLE_WORDS.length)];
        game = { type: 'wordle', secret, attempts: 0 };
        activeGames.set(key, game);
        if (!ctx.rawArgs) {
          return { text: `◈ *WORDLE STARTED*\nGuess a 5-letter word with: ${ctx.prefix}wordle CRANE` };
        }
      }
      const guess = (ctx.args[0] || '').toUpperCase();
      if (guess.length !== 5) {
        return { text: `Enter a 5-letter word (e.g. ${ctx.prefix}wordle PULSE).`, isError: true };
      }
      game.attempts += 1;
      const feedback = guess
        .split('')
        .map((ch, i) => (game!.secret[i] === ch ? `[${ch}]` : game!.secret.includes(ch) ? `(${ch})` : ` ${ch} `))
        .join(' ');
      if (guess === game.secret) {
        activeGames.delete(key);
        return { text: `◈ *WORDLE VICTORY!* (${game.attempts}/6)\n${feedback}` };
      }
      if (game.attempts >= 6) {
        const ans = game.secret;
        activeGames.delete(key);
        return { text: `◈ *WORDLE OVER*\n${feedback}\nWord was: *${ans}*` };
      }
      return {
        text: `◈ *WORDLE* (Attempt ${game.attempts}/6)\n${feedback}\nLegend: [X]=Exact · (X)=Wrong Spot`,
      };
    },
  },
  {
    name: 'hangman',
    aliases: ['hm'],
    category: 'GAMES',
    description: 'Start or guess a letter in Hangman.',
    usage: '.hangman <letter>',
    execute(ctx) {
      const words = ['QUANTUM', 'NEON', 'WHATSAPP', 'MATRIX', 'GALAXY'];
      const key = `${ctx.sender}:hangman`;
      let game = activeGames.get(key);
      if (!game) {
        game = { type: 'hangman', secret: words[Math.floor(Math.random() * words.length)], attempts: 0 };
        activeGames.set(key, game);
        return { text: `◈ *HANGMAN STARTED* (${game.secret.length} letters)\nGuess a letter or word: ${ctx.prefix}hangman A` };
      }
      const guess = (ctx.args[0] || '').toUpperCase();
      if (!guess) return { text: `Send a letter or full word: ${ctx.prefix}hangman <guess>`, isError: true };
      if (guess === game.secret) {
        activeGames.delete(key);
        return { text: `◈ *HANGMAN WON!* The word was *${guess}*.` };
      }
      const masked = game.secret
        .split('')
        .map((ch) => (guess.includes(ch) ? ch : '_'))
        .join(' ');
      return { text: `◈ *HANGMAN*\n${masked}\nTry guessing the full word with ${ctx.prefix}hangman <WORD>` };
    },
  },
  {
    name: 'tictactoe',
    aliases: ['ttt', 'xo'],
    category: 'GAMES',
    description: 'Play a round of Tic-Tac-Toe against PRIDE AI.',
    usage: '.tictactoe [cell 1-9]',
    execute(ctx) {
      const cell = Number(ctx.args[0]);
      const board = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
      if (Number.isInteger(cell) && cell >= 1 && cell <= 9) {
        board[cell - 1] = 'X';
        const open = board.findIndex((c) => c !== 'X' && c !== 'O');
        if (open >= 0) board[open] = 'O';
      }
      const grid = [
        `${board[0]} │ ${board[1]} │ ${board[2]}`,
        '──┼───┼──',
        `${board[3]} │ ${board[4]} │ ${board[5]}`,
        '──┼───┼──',
        `${board[6]} │ ${board[7]} │ ${board[8]}`,
      ].join('\n');
      return { text: `◈ *TIC-TAC-TOE*\n${grid}\n\nPlay move: ${ctx.prefix}tictactoe <1-9>` };
    },
  },
  {
    name: 'rps',
    aliases: ['rockpaperscissors'],
    category: 'GAMES',
    description: 'Play Rock, Paper, Scissors against PRIDE AI.',
    usage: '.rps <rock|paper|scissors>',
    execute(ctx) {
      const choice = (ctx.args[0] || '').toLowerCase();
      const valid = ['rock', 'paper', 'scissors'];
      if (!valid.includes(choice)) {
        return { text: `Usage: ${ctx.prefix}rps <rock|paper|scissors>`, isError: true };
      }
      const bot = valid[Math.floor(Math.random() * valid.length)];
      let result = 'Draw!';
      if (
        (choice === 'rock' && bot === 'scissors') ||
        (choice === 'paper' && bot === 'rock') ||
        (choice === 'scissors' && bot === 'paper')
      ) {
        result = 'You Win!';
      } else if (choice !== bot) {
        result = 'PRIDE AI Wins!';
      }
      return { text: `◈ *ROCK PAPER SCISSORS*\nYou: ${choice} · Bot: ${bot}\nResult: *${result}*` };
    },
  },
  {
    name: 'guess',
    aliases: ['guessnum'],
    category: 'GAMES',
    description: 'Guess a number between 1 and 10.',
    usage: '.guess <1-10>',
    execute(ctx) {
      const n = Number(ctx.args[0]);
      if (!Number.isInteger(n) || n < 1 || n > 10) {
        return { text: `Usage: ${ctx.prefix}guess <1-10>`, isError: true };
      }
      const secret = Math.floor(Math.random() * 10) + 1;
      return {
        text:
          n === secret
            ? `◈ *EXACT MATCH!* The number was ${secret}.`
            : `◈ *CLOSE!* You guessed ${n}, PRIDE AI chose ${secret}.`,
      };
    },
  },
];

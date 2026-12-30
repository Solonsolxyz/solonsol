// Client-side replacement for the Cloudflare Worker API used by OpenKrillion.
// This lets the MIT-licensed game run as a static page on solonsol.xyz,
// backed by the upstream repository's included sample puzzle bank.
import { DEMO } from './src/demo.mjs';
import { TIERS, matchAnswer, etDate, resetAt, ROUND_MS, PREVIEW_MS } from './public/rules.mjs';

const RUNS_KEY = 'solonsol:openkrillion:runs';
const realFetch = window.fetch.bind(window);

function readRuns() {
  try {
    const parsed = JSON.parse(localStorage.getItem(RUNS_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeRuns(runs) {
  try {
    localStorage.setItem(RUNS_KEY, JSON.stringify(runs));
  } catch {
    // Private browsing can limit storage; the current session still works in memory.
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function fail(message, status = 400) {
  return json({ error: message }, status);
}

function dayNumberFor(date) {
  return Math.floor((Date.parse(date) - Date.parse('2026-07-16')) / 86400000) + 1;
}

function state(run) {
  const date = run.date;
  const results = run.results || [];
  return {
    date,
    dayNumber: dayNumberFor(date),
    sample: true,
    source: DEMO.source,
    resetsAt: resetAt(date),
    prompts: DEMO.prompts.map(({ id, text }) => ({ id, text })),
    runId: run.id,
    mode: run.mode,
    round: run.round,
    roundStart: run.roundStart,
    pausedAt: run.pausedAt || null,
    serverNow: Date.now(),
    completed: !!run.completed,
    results,
    score: results.reduce((sum, r) => sum + r.score, 0),
  };
}

function findRun(runs, id) {
  return /^[a-f0-9-]{36}$/.test(id || '') ? runs[id] || null : null;
}

function runForDate(runs, date, mode) {
  if (mode === 'daily') {
    return Object.values(runs).find((r) => r.mode === 'daily' && r.date === date) || null;
  }
  return null;
}

function createRun(runs, mode) {
  const date = etDate();
  const id = crypto.randomUUID();
  const run = {
    id,
    date,
    mode,
    round: 0,
    roundStart: Date.now() + PREVIEW_MS,
    pausedAt: null,
    completed: false,
    results: [],
  };
  runs[id] = run;
  return run;
}

async function handle(endpoint, url, init = {}) {
  const runs = readRuns();
  const method = (init.method || 'GET').toUpperCase();
  let body = {};
  if (init.body) {
    try {
      body = JSON.parse(init.body);
    } catch {
      return fail('Invalid request.');
    }
  }

  if (method === 'GET' && endpoint === 'today') {
    const date = etDate();
    return json({
      date,
      dayNumber: dayNumberFor(date),
      sample: true,
      source: DEMO.source,
      resetsAt: resetAt(date),
      prompts: DEMO.prompts.map(({ id, text }) => ({ id, text })),
    });
  }

  if (method === 'GET' && endpoint === 'state') {
    const run = findRun(runs, url.searchParams.get('run'));
    return run ? json(state(run)) : fail('Dive not found on this browser.', 404);
  }

  if (method === 'GET' && endpoint === 'review') {
    const run = findRun(runs, url.searchParams.get('run'));
    if (!run?.completed) return fail('Finish your dive before opening the answer sheet.', 403);
    return json({
      prompts: DEMO.prompts.map((p) => ({
        ...p,
        answers: p.answers
          .map((a) => ({ ...a, score: TIERS[a.tier].score }))
          .sort((a, b) => b.score - a.score || a.answer.localeCompare(b.answer)),
      })),
      population: 0,
      betterThan: null,
      dist: Array.from({ length: 71 }, () => 0),
    });
  }

  if (method !== 'POST') return fail('Unknown endpoint.', 404);

  if (endpoint === 'start') {
    const mode = body.practice === true ? 'practice' : 'daily';
    const date = etDate();
    let run = runForDate(runs, date, mode);
    if (!run) {
      run = createRun(runs, mode);
      writeRuns(runs);
    }
    return json(state(run));
  }

  if (endpoint === 'pause') {
    const run = findRun(runs, body.runId);
    if (!run) return fail('Dive not found.', 404);
    const now = Date.now();
    if (body.paused === true && !run.completed && run.roundStart !== null && !run.pausedAt && now <= run.roundStart + ROUND_MS) {
      run.pausedAt = now;
      writeRuns(runs);
    } else if (body.paused === false && run.pausedAt) {
      run.roundStart = run.roundStart + (now - run.pausedAt);
      run.pausedAt = null;
      writeRuns(runs);
    }
    return json(state(run));
  }

  if (endpoint === 'next') {
    const run = findRun(runs, body.runId);
    if (!run) return fail('Dive not found.', 404);
    if (run.pausedAt) return fail('Close the menu to resume your dive.', 409);
    if (!run.completed && run.roundStart === null) {
      run.roundStart = Date.now() + PREVIEW_MS;
      writeRuns(runs);
    }
    return json(state(run));
  }

  if (endpoint === 'answer') {
    const run = findRun(runs, body.runId);
    if (!run) return fail('Dive not found.', 404);
    if (run.pausedAt) return fail('Close the menu to resume your dive.', 409);
    if (run.completed || run.roundStart === null || body.round !== run.round) {
      return json({ state: state(run), alreadyScored: true });
    }
    const now = Date.now();
    if (now < run.roundStart) return fail('The answer window has not opened yet.', 409);
    const prompt = DEMO.prompts[run.round];
    const raw = typeof body.answer === 'string' ? body.answer.trim().slice(0, 256) : '';
    const late = now > run.roundStart + ROUND_MS;
    const timely = !late || (body.timeout === true && now <= run.roundStart + ROUND_MS + 1500);
    const match = raw && timely ? matchAnswer(raw, prompt.answers) : null;
    if (!match && raw && !late && !body.timeout) {
      return json({ rejected: true, message: `“${raw}”: no echo. try again` });
    }
    if (match?.correction && body.confirm !== true && !late && !body.timeout && body.previewCorrection !== false) {
      return json({ correction: match.answer, original: raw });
    }
    const result = {
      round: run.round,
      rawAnswer: raw || null,
      answer: match?.answer || null,
      tier: match?.tier || null,
      score: match ? TIERS[match.tier].score : 0,
      quip: match?.quip || null,
      promptText: prompt.text,
    };
    const accepted = {
      round: result.round,
      rawAnswer: result.rawAnswer,
      answer: result.answer,
      tier: result.tier,
      score: result.score,
      quip: result.quip,
    };
    run.results.push(accepted);
    run.round = result.round + 1;
    run.roundStart = null;
    run.completed = result.round === 6;
    writeRuns(runs);
    return json({ result: { ...result, ...accepted }, state: state(run) });
  }

  if (endpoint === 'feedback') {
    return json({ ok: true });
  }

  return fail('Unknown endpoint.', 404);
}

window.fetch = async (input, init) => {
  const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const url = new URL(rawUrl, location.href);
  const match = url.pathname.match(/(?:^|\/)api\/(.+)$/);
  if (match) {
    try {
      return await handle(match[1], url, init);
    } catch (error) {
      console.error('OpenKrillion static API error:', error);
      return fail('The signal is temporarily lost. Please retry.', 503);
    }
  }
  return realFetch(input, init);
};

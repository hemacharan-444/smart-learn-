import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use((_req: Request, res: Response, next) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

// Validation schemas
const generateQuizSchema = z.object({
  topicTitle: z.string().trim().min(1).max(160),
  subjectName: z.string().trim().min(1).max(100),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  questionCount: z.number().int().min(3).max(10).default(5),
  notes: z.string().max(1200).optional(),
});

const recommendationSchema = z.object({
  academicLevel: z.string().max(60).default('Undergraduate'),
  studyGoalMinutesPerDay: z.number().min(5).max(720).default(60),
  targetRetentionPercent: z.number().min(50).max(100).default(75),
  topics: z
    .array(
      z.object({
        id: z.string().max(128),
        title: z.string().max(160),
        subjectName: z.string().max(100),
        difficulty: z.enum(['easy', 'medium', 'hard']),
        retentionEstimate: z.number().min(0).max(100),
        riskCategory: z.enum(['High', 'Medium', 'Low']),
        daysSinceLastReview: z.number().min(0).max(3650),
        averageQuizScore: z.number().min(0).max(100).nullable().optional(),
        revisionCount: z.number().min(0).max(10000),
      })
    )
    .max(30),
  overdueTasksCount: z.number().int().min(0).max(1000).default(0),
});

const explainSchema = z.object({
  topicTitle: z.string().trim().min(1).max(160),
  subjectName: z.string().trim().min(1).max(100),
  question: z.string().trim().min(1).max(600),
  selectedOption: z.string().max(300),
  correctOption: z.string().max(300),
});

function formatAiError(error: unknown): { status: number; message: string } {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const lower = rawMessage.toLowerCase();

  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 503,
      message: 'AI service key is not configured yet. Please add GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'The AI API key appears invalid or lacks permission. Please verify it in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'AI quota limit reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 502,
    message: 'Unable to reach the AI service right now. Please try again shortly.',
  };
}

// POST /api/ai/generate-quiz
app.post('/api/ai/generate-quiz', async (req: Request, res: Response) => {
  const parsed = generateQuizSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid quiz request parameters.', details: parsed.error.flatten() });
    return;
  }

  const { topicTitle, subjectName, difficulty, questionCount, notes } = parsed.data;

  try {
    const promptLines = [
      `Generate exactly ${questionCount} distinct multiple-choice assessment questions.`,
      `Subject: ${subjectName}`,
      `Topic: ${topicTitle}`,
      `Difficulty: ${difficulty}`,
      notes ? `Student study notes to draw from where helpful: ${notes}` : '',
      'Requirements:',
      '- Each question must have exactly 4 plausible, clear answer options.',
      '- Avoid trick wording; test genuine conceptual understanding and application.',
      '- Provide correctIndex as an integer 0, 1, 2, or 3 matching the options array.',
      '- Provide a concise 1-2 sentence explanation teaching why the correct answer is right.',
    ].filter(Boolean);

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are an experienced academic educator designing fair, diagnostic multiple-choice quizzes that strengthen long-term memory recall.',
      input: promptLines.join('\n'),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  question: { type: 'string' },
                  options: {
                    type: 'array',
                    items: { type: 'string' },
                  },
                  correctIndex: { type: 'integer' },
                  explanation: { type: 'string' },
                },
                required: ['question', 'options', 'correctIndex', 'explanation'],
              },
            },
          },
          required: ['questions'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'AI returned an empty quiz response. Please try again.' });
      return;
    }

    const parsedJson = JSON.parse(rawText) as {
      questions?: Array<{
        question: string;
        options: string[];
        correctIndex: number;
        explanation: string;
      }>;
    };

    const sanitizedQuestions = (parsedJson.questions ?? [])
      .slice(0, questionCount)
      .map((q) => ({
        question: String(q.question || '').trim().slice(0, 500),
        options: Array.isArray(q.options)
          ? q.options.slice(0, 4).map((opt) => String(opt || '').trim().slice(0, 240))
          : [],
        correctIndex:
          typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex <= 3
            ? Math.trunc(q.correctIndex)
            : 0,
        explanation: String(q.explanation || '').trim().slice(0, 500),
      }))
      .filter((q) => q.question.length > 0 && q.options.length === 4);

    if (sanitizedQuestions.length === 0) {
      res.status(502).json({ error: 'Generated quiz format was incomplete. Please try again.' });
      return;
    }

    res.json({ questions: sanitizedQuestions });
  } catch (error) {
    console.error('Error generating quiz:', error);
    const { status, message } = formatAiError(error);
    res.status(status).json({ error: message });
  }
});

// POST /api/ai/recommendations
app.post('/api/ai/recommendations', async (req: Request, res: Response) => {
  const parsed = recommendationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid recommendation payload.' });
    return;
  }

  const { academicLevel, studyGoalMinutesPerDay, targetRetentionPercent, topics, overdueTasksCount } =
    parsed.data;

  try {
    const summaryText = topics.length
      ? topics
          .map(
            (t) =>
              `- [${t.id}] "${t.title}" (${t.subjectName}) | difficulty=${t.difficulty} | estRetention=${t.retentionEstimate}% | risk=${t.riskCategory} | daysSinceReview=${t.daysSinceLastReview} | avgQuiz=${t.averageQuizScore ?? 'none'} | revisions=${t.revisionCount}`
          )
          .join('\n')
      : 'No topics logged yet.';

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are an evidence-based learning strategist specializing in spaced repetition, active recall, and interleaving. Give practical, specific study recommendations grounded strictly in the provided learner metrics. Always describe retention values as estimates.',
      input: [
        `Student profile: ${academicLevel}, daily study goal ${studyGoalMinutesPerDay} min, target retention threshold ${targetRetentionPercent}%.`,
        `Overdue revision tasks: ${overdueTasksCount}.`,
        'Current topics:',
        summaryText,
        '',
        'Generate 4 concise, high-impact study recommendations referencing exact topic titles and recommending actionType ("revise", "quiz", "practice", or "schedule") and priority ("High", "Medium", or "Low"). Include targetTopicId and targetTopicTitle when tied to a specific topic (use empty string "" if general).',
      ].join('\n'),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            recommendations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  rationale: { type: 'string' },
                  actionType: { type: 'string', enum: ['revise', 'quiz', 'practice', 'schedule'] },
                  priority: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                  targetTopicId: { type: 'string' },
                  targetTopicTitle: { type: 'string' },
                },
                required: ['title', 'rationale', 'actionType', 'priority', 'targetTopicId', 'targetTopicTitle'],
              },
            },
          },
          required: ['recommendations'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'AI returned an empty recommendation response.' });
      return;
    }

    const parsedJson = JSON.parse(rawText) as {
      recommendations?: Array<{
        title: string;
        rationale: string;
        actionType: 'revise' | 'quiz' | 'practice' | 'schedule';
        priority: 'High' | 'Medium' | 'Low';
        targetTopicId: string;
        targetTopicTitle: string;
      }>;
    };

    const validTopicIds = new Set(topics.map((t) => t.id));
    const cleaned = (parsedJson.recommendations ?? []).slice(0, 5).map((r) => ({
      title: String(r.title || '').trim().slice(0, 140),
      rationale: String(r.rationale || '').trim().slice(0, 480),
      actionType: ['revise', 'quiz', 'practice', 'schedule'].includes(r.actionType) ? r.actionType : 'revise',
      priority: ['High', 'Medium', 'Low'].includes(r.priority) ? r.priority : 'Medium',
      targetTopicId: validTopicIds.has(r.targetTopicId) ? r.targetTopicId : '',
      targetTopicTitle: validTopicIds.has(r.targetTopicId)
        ? String(r.targetTopicTitle || '').trim().slice(0, 160)
        : '',
    }));

    res.json({ recommendations: cleaned });
  } catch (error) {
    console.error('Error generating recommendations:', error);
    const { status, message } = formatAiError(error);
    res.status(status).json({ error: message });
  }
});

// POST /api/ai/explain-question
app.post('/api/ai/explain-question', async (req: Request, res: Response) => {
  const parsed = explainSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid explanation request.' });
    return;
  }

  const { topicTitle, subjectName, question, selectedOption, correctOption } = parsed.data;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are a patient tutor explaining why a specific quiz option is correct using a crisp analogy and one memory tip. Keep the response under 110 words in plain text.',
      input: [
        `Subject: ${subjectName}`,
        `Topic: ${topicTitle}`,
        `Question: ${question}`,
        `Student chose: ${selectedOption}`,
        `Correct answer: ${correctOption}`,
        'Explain the concept clearly and give one short active-recall memory hook.',
      ].join('\n'),
      store: false,
      generation_config: { thinking_level: 'low' },
    });

    const explanation = interaction.output_text?.trim();
    if (!explanation) {
      res.status(502).json({ error: 'Could not generate explanation.' });
      return;
    }

    res.json({ explanation });
  } catch (error) {
    console.error('Error explaining question:', error);
    const { status, message } = formatAiError(error);
    res.status(status).json({ error: message });
  }
});

// Mount Vite in dev or serve static bundle in production
async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Learn server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

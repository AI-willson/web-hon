import { Router } from 'express';
import path from 'path';
import fs from 'fs/promises';
import fsSync from 'fs';

const router = Router();

const problemsRootCandidates = [
  path.resolve(process.cwd(), 'backend', 'data', 'problems'),
  path.resolve(process.cwd(), 'data', 'problems'),
];

const problemsRoot =
  problemsRootCandidates.find((candidate) => {
    try {
      return fsSync.existsSync(candidate);
    } catch (_error) {
      return false;
    }
  }) || problemsRootCandidates[0];

const eventsPath = path.join(problemsRoot, 'events.json');

async function readEvents() {
  const raw = await fs.readFile(eventsPath, 'utf-8');
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : [];
}

router.get('/quiz/events', async (_req, res, next) => {
  try {
    const events = await readEvents();
    const response = events.map((event) => ({
      id: event.id,
      title: event.title,
      description: event.description,
      duration: event.duration,
      passingScore: event.passingScore ?? 60,
      contact: event.contact ?? null,
    }));
    res.json({ success: true, data: response });
  } catch (error) {
    next(error);
  }
});

router.get('/quiz/events/:eventId', async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const events = await readEvents();
    const event = events.find((item) => item.id === eventId);

    if (!event) {
      return res.status(404).json({ success: false, message: '赛事未找到' });
    }

    if (!event.questionFile) {
      return res.status(500).json({ success: false, message: '赛事题库未配置' });
    }

    const questionPath = path.resolve(problemsRoot, event.questionFile);
    if (!questionPath.startsWith(problemsRoot)) {
      return res.status(400).json({ success: false, message: '非法题库路径' });
    }

    const rawQuestions = await fs.readFile(questionPath, 'utf-8');
    const questionData = JSON.parse(rawQuestions);

    res.json({
      success: true,
      data: {
        id: event.id,
        title: event.title,
        description: event.description,
        duration: event.duration,
        contact: event.contact ?? null,
        passingScore: questionData.passingScore ?? event.passingScore ?? 60,
        questions: Array.isArray(questionData.questions) ? questionData.questions : [],
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;


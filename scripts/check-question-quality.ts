import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  findMissingKnowledgePointRefs,
  findRepeatedOptionTexts,
  type KnowledgePointIdInput,
  type KnowledgePointRefInput,
  type QuestionQualityInput,
} from '../src/shared/question-quality';

const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.resolve(process.cwd(), 'data');
const questionBankPath = path.resolve(dataDir, 'question-bank.json');
const knowledgeBasePath = path.resolve(dataDir, 'knowledge-base.json');
const maxRepeats = Number(process.env.MAX_OPTION_REPEATS ?? 20);

const questions = JSON.parse(readFileSync(questionBankPath, 'utf8')) as Array<QuestionQualityInput & KnowledgePointRefInput>;
const knowledgePoints = JSON.parse(readFileSync(knowledgeBasePath, 'utf8')) as KnowledgePointIdInput[];
const repeatedOptions = findRepeatedOptionTexts(questions, { maxRepeats });
const missingKnowledgePointRefs = findMissingKnowledgePointRefs(questions, knowledgePoints);

console.log(JSON.stringify({
  questionBankPath,
  knowledgeBasePath,
  questions: questions.length,
  knowledgePoints: knowledgePoints.length,
  maxOptionRepeats: maxRepeats,
  repeatedTemplateOptions: repeatedOptions.map((item) => ({
    text: item.text,
    count: item.count,
    examples: item.questionIds.slice(0, 8),
  })),
  missingKnowledgePointRefs,
}, null, 2));

if (repeatedOptions.length > 0 || missingKnowledgePointRefs.length > 0) {
  process.exitCode = 1;
}

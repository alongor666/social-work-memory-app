import { readFileSync } from 'node:fs';
import path from 'node:path';
import { findRepeatedOptionTexts, type QuestionQualityInput } from '../src/shared/question-quality';

const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.resolve(process.cwd(), 'data');
const questionBankPath = path.resolve(dataDir, 'question-bank.json');
const maxRepeats = Number(process.env.MAX_OPTION_REPEATS ?? 20);

const questions = JSON.parse(readFileSync(questionBankPath, 'utf8')) as QuestionQualityInput[];
const repeatedOptions = findRepeatedOptionTexts(questions, { maxRepeats });

console.log(JSON.stringify({
  questionBankPath,
  questions: questions.length,
  maxOptionRepeats: maxRepeats,
  repeatedTemplateOptions: repeatedOptions.map((item) => ({
    text: item.text,
    count: item.count,
    examples: item.questionIds.slice(0, 8),
  })),
}, null, 2));

if (repeatedOptions.length > 0) {
  process.exitCode = 1;
}

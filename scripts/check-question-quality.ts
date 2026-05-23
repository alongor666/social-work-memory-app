import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  analyzeQuestionQuality,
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
const quality = analyzeQuestionQuality(questions);
const errors = [
  ...quality.errors,
  ...repeatedOptions.flatMap((item) =>
    item.questionIds.map((questionId) => ({
      level: 'error' as const,
      ruleId: 'repeated-template-option',
      questionId,
      message: `选项文案重复 ${item.count} 次：${item.text}`,
    })),
  ),
  ...missingKnowledgePointRefs.map((item) => ({
    level: 'error' as const,
    ruleId: 'missing-knowledge-point-ref',
    questionId: item.questionId,
    message: `题目引用了不存在的知识点 ${item.knowledgePointId}`,
  })),
];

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
  errors,
  warnings: quality.warnings,
}, null, 2));

if (errors.length > 0) {
  process.exitCode = 1;
}

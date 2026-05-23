export interface QuestionQualityInput {
  id: string;
  questionType?: string;
  question?: string;
  options?: Array<{ id: string; text: string }>;
  answer?: string | string[];
  explanation?: string;
  practiceFocus?: string;
  sourceAuthority?: string;
}

export interface KnowledgePointRefInput {
  id: string;
  knowledgePointId?: string;
}

export interface KnowledgePointIdInput {
  id: string;
}

export interface RepeatedOptionTextFinding {
  text: string;
  count: number;
  questionIds: string[];
}

export interface RepeatedOptionTextOptions {
  maxRepeats?: number;
  minTextLength?: number;
}

export interface MissingKnowledgePointRefFinding {
  questionId: string;
  knowledgePointId: string;
}

export interface QuestionQualityFinding {
  level: 'error' | 'warning';
  ruleId: string;
  questionId: string;
  message: string;
}

export interface QuestionQualityResult {
  errors: QuestionQualityFinding[];
  warnings: QuestionQualityFinding[];
}

const PROHIBITED_NUMBERING = /(^|\n)\s*(?:\d+[.、]|[①②③④⑤⑥⑦⑧⑨⑩]|[一二三四五六七八九十]+[、.．、])/;
const NON_SOCIAL_WORK_TERMS = ['股票投资', '投资直播', '电商运营', '编程刷题', '房产炒作', '营销裂变'];

export function analyzeQuestionQuality(questions: QuestionQualityInput[]): QuestionQualityResult {
  const errors: QuestionQualityFinding[] = [];
  const warnings: QuestionQualityFinding[] = [];

  for (const question of questions) {
    errors.push(...findProhibitedNumbering(question));
    errors.push(...findAnswerOptionMismatches(question));
    errors.push(...findMultipleAnswerCountErrors(question));
    warnings.push(...findLearningMetadataWarnings(question));
    warnings.push(...findNonSocialWorkDistractorWarnings(question));
  }

  return { errors, warnings };
}

export function findRepeatedOptionTexts(
  questions: QuestionQualityInput[],
  options: RepeatedOptionTextOptions = {},
): RepeatedOptionTextFinding[] {
  const maxRepeats = options.maxRepeats ?? 20;
  const minTextLength = options.minTextLength ?? 6;
  const rowsByText = new Map<string, { displayText: string; questionIds: Set<string> }>();

  for (const question of questions) {
    for (const option of question.options ?? []) {
      const text = normalizeOptionText(option.text);
      if (text.length < minTextLength) continue;

      const row = rowsByText.get(text) ?? { displayText: option.text.trim(), questionIds: new Set<string>() };
      row.questionIds.add(question.id);
      rowsByText.set(text, row);
    }
  }

  return [...rowsByText.values()]
    .map((row) => ({
      text: row.displayText,
      count: row.questionIds.size,
      questionIds: [...row.questionIds],
    }))
    .filter((row) => row.count > maxRepeats)
    .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text, 'zh-Hans-CN'));
}

export function findMissingKnowledgePointRefs(
  questions: KnowledgePointRefInput[],
  knowledgePoints: KnowledgePointIdInput[],
): MissingKnowledgePointRefFinding[] {
  const knownIds = new Set(knowledgePoints.map((item) => item.id));
  return questions
    .filter((question) => question.knowledgePointId && !knownIds.has(question.knowledgePointId))
    .map((question) => ({
      questionId: question.id,
      knowledgePointId: question.knowledgePointId!,
    }));
}

function normalizeOptionText(value: string): string {
  return value
    .replace(/[\s，。；：、,.!！?？（）()《》“”"'‘’]/g, '')
    .trim();
}

function findProhibitedNumbering(question: QuestionQualityInput): QuestionQualityFinding[] {
  return [
    ['question', question.question],
    ['explanation', question.explanation],
    ...(question.options ?? []).map((option) => [`option ${option.id}`, option.text] as const),
  ]
    .filter(([, value]) => Boolean(value && PROHIBITED_NUMBERING.test(value)))
    .map(([field]) => ({
      level: 'error' as const,
      ruleId: 'no-prohibited-numbering',
      questionId: question.id,
      message: `字段 ${field} 含有违规编号，请改为自然语言表达。`,
    }));
}

function findAnswerOptionMismatches(question: QuestionQualityInput): QuestionQualityFinding[] {
  if (question.answer === undefined) return [];
  const options = question.options ?? [];
  const allowed = new Set(options.flatMap((option) => [String(option.id), String(option.text)]));
  const answers = Array.isArray(question.answer) ? question.answer : [question.answer];
  const missing = answers.filter((answer) => !allowed.has(String(answer)));
  if (missing.length === 0) return [];
  return [{
    level: 'error',
    ruleId: 'answer-must-match-option',
    questionId: question.id,
    message: `答案 ${missing.map(String).join('、')} 不存在于选项 id 或选项文本中。`,
  }];
}

function findMultipleAnswerCountErrors(question: QuestionQualityInput): QuestionQualityFinding[] {
  if (question.questionType !== 'multiple') return [];
  const answers = Array.isArray(question.answer) ? question.answer : question.answer === undefined ? [] : [question.answer];
  if (answers.length >= 2) return [];
  return [{
    level: 'error',
    ruleId: 'multiple-answer-count',
    questionId: question.id,
    message: '多选题答案数量不能少于两个。',
  }];
}

function findLearningMetadataWarnings(question: QuestionQualityInput): QuestionQualityFinding[] {
  const missing = [
    ['explanation', question.explanation],
    ['practiceFocus', question.practiceFocus],
    ['sourceAuthority', question.sourceAuthority],
  ].filter(([, value]) => !value || !String(value).trim());
  if (missing.length === 0) return [];
  return [{
    level: 'warning',
    ruleId: 'required-learning-metadata',
    questionId: question.id,
    message: `缺少学习反馈元数据：${missing.map(([field]) => field).join('、')}。`,
  }];
}

function findNonSocialWorkDistractorWarnings(question: QuestionQualityInput): QuestionQualityFinding[] {
  const text = [question.question, question.explanation, ...(question.options ?? []).map((option) => option.text)]
    .filter(Boolean)
    .join('\n');
  const matched = NON_SOCIAL_WORK_TERMS.filter((term) => text.includes(term));
  if (matched.length === 0) return [];
  return [{
    level: 'warning',
    ruleId: 'non-social-work-distractor',
    questionId: question.id,
    message: `疑似非社工干扰项：${matched.join('、')}。`,
  }];
}

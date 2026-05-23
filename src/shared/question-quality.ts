export interface QuestionQualityInput {
  id: string;
  options?: Array<{ id: string; text: string }>;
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

import { describe, expect, it } from 'vitest';
import {
  findMissingKnowledgePointRefs,
  findRepeatedOptionTexts,
  type KnowledgePointRefInput,
  type QuestionQualityInput,
} from '../src/shared/question-quality';

const makeQuestion = (id: string, optionText: string): QuestionQualityInput => ({
  id,
  options: [
    { id: 'A', text: optionText },
    { id: 'B', text: `差异选项-${id}` },
  ],
});

describe('question quality', () => {
  it('flags repeated template option texts across questions', () => {
    const bank = [
      makeQuestion('q1', '只按熟人经验判断政策能否适用'),
      makeQuestion('q2', '只按熟人经验判断政策能否适用'),
      makeQuestion('q3', '只按熟人经验判断政策能否适用'),
      makeQuestion('q4', '结合政策条件、办理程序和权利救济进行判断'),
    ];

    expect(findRepeatedOptionTexts(bank, { maxRepeats: 2 })).toEqual([
      {
        text: '只按熟人经验判断政策能否适用',
        count: 3,
        questionIds: ['q1', 'q2', 'q3'],
      },
    ]);
  });

  it('ignores short labels because they are often legitimate option atoms', () => {
    const bank = [
      makeQuestion('q1', '社区'),
      makeQuestion('q2', '社区'),
      makeQuestion('q3', '社区'),
    ];

    expect(findRepeatedOptionTexts(bank, { maxRepeats: 2, minTextLength: 6 })).toEqual([]);
  });

  it('flags questions that reference missing knowledge points', () => {
    const questions: KnowledgePointRefInput[] = [
      { id: 'q1', knowledgePointId: 'kp-known' },
      { id: 'q2', knowledgePointId: 'kp-missing' },
    ];
    const knowledgePoints = [{ id: 'kp-known' }];

    expect(findMissingKnowledgePointRefs(questions, knowledgePoints)).toEqual([
      {
        questionId: 'q2',
        knowledgePointId: 'kp-missing',
      },
    ]);
  });
});

import { describe, expect, it } from 'vitest';
import {
  analyzeQuestionQuality,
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

  it('flags prohibited numbering in question text and explanation', () => {
    expect(analyzeQuestionQuality([{
      ...qualityQuestion('q-numbering'),
      question: '1. 下列说法正确的是？',
      explanation: '一、这是解析编号。',
    }]).errors).toEqual([
      expect.objectContaining({
        ruleId: 'no-prohibited-numbering',
        questionId: 'q-numbering',
      }),
      expect.objectContaining({
        ruleId: 'no-prohibited-numbering',
        questionId: 'q-numbering',
      }),
    ]);
  });

  it('flags answers that do not match option ids or option text', () => {
    expect(analyzeQuestionQuality([{
      ...qualityQuestion('q-answer'),
      answer: 'Z',
    }]).errors).toContainEqual(expect.objectContaining({
      ruleId: 'answer-must-match-option',
      questionId: 'q-answer',
    }));
  });

  it('flags multiple choice questions with fewer than two answers', () => {
    expect(analyzeQuestionQuality([{
      ...qualityQuestion('q-multiple'),
      questionType: 'multiple',
      answer: ['A'],
    }]).errors).toContainEqual(expect.objectContaining({
      ruleId: 'multiple-answer-count',
      questionId: 'q-multiple',
    }));
  });

  it('warns about missing metadata and non-social-work distractors', () => {
    const result = analyzeQuestionQuality([{
      ...qualityQuestion('q-warning'),
      practiceFocus: '',
      sourceAuthority: '',
      options: [
        { id: 'A', text: '按社会工作流程评估服务对象需求' },
        { id: 'B', text: '建议服务对象参与股票投资直播' },
      ],
    }]);

    expect(result.warnings).toEqual(expect.arrayContaining([
      expect.objectContaining({ ruleId: 'required-learning-metadata', questionId: 'q-warning' }),
      expect.objectContaining({ ruleId: 'non-social-work-distractor', questionId: 'q-warning' }),
    ]));
  });
});

function qualityQuestion(id: string): QuestionQualityInput {
  return {
    id,
    questionType: 'single',
    question: '下列说法正确的是？',
    options: [
      { id: 'A', text: '按社会工作流程评估服务对象需求' },
      { id: 'B', text: '只凭个人经验判断' },
    ],
    answer: 'A',
    explanation: '解析完整。',
    practiceFocus: '政策适用',
    sourceAuthority: '考试大纲',
  };
}

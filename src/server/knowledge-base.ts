import { existsSync, readFileSync } from 'node:fs';
import type { KnowledgePoint } from '../shared/knowledge-base.js';
import { getKnowledgeBasePath } from './paths.js';

let cachedKnowledgeBase: KnowledgePoint[] | null = null;

export function loadKnowledgeBase(): KnowledgePoint[] {
  if (cachedKnowledgeBase) return cachedKnowledgeBase;
  const knowledgeBasePath = getKnowledgeBasePath();
  if (!existsSync(knowledgeBasePath)) {
    throw new KnowledgeBaseMissingError();
  }
  cachedKnowledgeBase = JSON.parse(readFileSync(knowledgeBasePath, 'utf8')) as KnowledgePoint[];
  return cachedKnowledgeBase;
}

export function findKnowledgePointById(id: string): KnowledgePoint | null {
  return loadKnowledgeBase().find((item) => item.id === id) ?? null;
}

export class KnowledgeBaseMissingError extends Error {
  constructor() {
    super('知识库文件不存在');
  }
}

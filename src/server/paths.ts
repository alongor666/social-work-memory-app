import path from 'node:path';

const projectRoot = process.cwd();

export function getDataDir(): string {
  return process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.resolve(projectRoot, 'data');
}

export function getQuestionBankPath(): string {
  return path.resolve(getDataDir(), 'question-bank.json');
}

export function getKnowledgeBasePath(): string {
  return path.resolve(getDataDir(), 'knowledge-base.json');
}

export function getStudyStorePath(): string {
  return path.resolve(getDataDir(), 'study-store.json');
}

export function getClientDistDir(): string {
  return process.env.CLIENT_DIST_DIR
    ? path.resolve(process.env.CLIENT_DIST_DIR)
    : path.resolve(projectRoot, 'dist/client');
}

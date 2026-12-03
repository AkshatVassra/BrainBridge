import { route } from '@/lib/auth';
import { db } from '@/lib/store';
import { INTERVIEW_PROVIDER } from '@/lib/interview-engine';

export const GET = route(() => {
  const store = db();
  return {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    storage: process.env.VERCEL && process.env.BLOB_READ_WRITE_TOKEN ? 'vercel-blob' : 'file',
    providers: { interview: INTERVIEW_PROVIDER, retrieval: 'bb-retrieval v1 (lexical, permission-aware)' },
    counts: { orgs: store.orgs.length, knowledge: store.knowledge.length },
  };
});

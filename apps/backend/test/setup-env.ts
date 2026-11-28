import path from 'node:path';

process.env.NODE_ENV ??= 'test';
process.env.DATABASE_URL ??= 'postgresql://csi@127.0.0.1:5432/csi';
process.env.PORT ??= '3001';
process.env.CORS_ORIGIN ??= 'http://localhost:3000';
process.env.LOG_LEVEL ??= 'error';
process.env.ISTAT_COMUNI_FILE ??= path.join(process.cwd(), 'test/fixtures/elenco-comuni-mini.xlsx');

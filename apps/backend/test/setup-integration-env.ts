const testDatabaseUrl = process.env.CSI_TEST_DATABASE_URL;

if (!testDatabaseUrl) {
  throw new Error('Set CSI_TEST_DATABASE_URL to the dedicated PostgreSQL database csi_test.');
}

const testDatabase = URL.parse(testDatabaseUrl);
if (
  !testDatabase ||
  !['postgresql:', 'postgres:'].includes(testDatabase.protocol) ||
  testDatabase.pathname !== '/csi_test'
) {
  throw new Error('CSI_TEST_DATABASE_URL must point to a PostgreSQL database named csi_test.');
}

process.env.DATABASE_URL = testDatabaseUrl;

import { cleanupFixtures, createAdminClient, loadFixtures, removeFixturesFile } from "./fixtures";

export default async function globalTeardown() {
  try {
    const fixtures = await loadFixtures();
    await cleanupFixtures(createAdminClient(), fixtures);
  } finally {
    await removeFixturesFile();
  }
}

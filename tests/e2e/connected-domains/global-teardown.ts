import { cleanupFixtures, createAdminClient, loadFixtures, removeFixturesFile } from "./fixtures";

export default async function globalTeardown() {
  try {
    await cleanupFixtures(createAdminClient(), await loadFixtures());
  } finally {
    await removeFixturesFile();
  }
}

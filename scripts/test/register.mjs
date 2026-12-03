// node --test setup (package.json "test"): lets tests import app modules that use the "@/" alias and
// extensionless relative imports, as Next resolves them. Dummy Sanity IDs only so sanity/env.ts loads;
// tests never call Sanity.
import { register } from 'node:module'

register('./resolve.mjs', import.meta.url)
process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ??= 'test-project'
process.env.NEXT_PUBLIC_SANITY_DATASET ??= 'test'

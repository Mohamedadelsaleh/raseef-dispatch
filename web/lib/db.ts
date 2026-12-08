import { MongoClient, type Db } from 'mongodb'

const uri = process.env.MONGODB_URI
const dbName = process.env.MONGODB_DB || 'raseef'

type GlobalWithMongo = typeof globalThis & { __raseefClient?: Promise<MongoClient> }

export function hasDatabase(): boolean {
  return Boolean(uri)
}

export async function getDb(): Promise<Db> {
  if (!uri) {
    throw new Error(
      'MONGODB_URI is not configured. Add it to .env.local for local runs or to the Vercel project settings.',
    )
  }
  const g = globalThis as GlobalWithMongo
  if (!g.__raseefClient) {
    const client = new MongoClient(uri, { maxPoolSize: 5, serverSelectionTimeoutMS: 8000 })
    g.__raseefClient = client.connect()
  }
  const client = await g.__raseefClient
  return client.db(dbName)
}

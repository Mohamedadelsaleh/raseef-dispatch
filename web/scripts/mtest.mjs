import { MongoClient } from 'mongodb'
const candidates = [
  'mongodb+srv://booking_app:bCEJEWRJVe6dEvAr@cluster0.qvp6tpp.mongodb.net/?retryWrites=true&w=majority',
  'mongodb+srv://booking_app:bCEJEWRJVe6dAr@cluster0.qvp6tpp.mongodb.net/?retryWrites=true&w=majority',
]
for (const uri of candidates) {
  const masked = uri.replace(/:([^:@]+)@/, ':***@')
  try {
    const c = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 })
    await c.connect()
    const admin = c.db('raseef').admin()
    const ping = await admin.ping()
    const dbs = await admin.listDatabases()
    console.log('OK', masked, JSON.stringify(ping), dbs.databases.map(d => d.name).join(','))
    await c.close()
  } catch (err) {
    console.log('FAIL', masked, err.message.slice(0, 120))
  }
}

import { Hono } from 'hono'
import type { Db } from '../../db/client'
import { parseOrThrow } from '../../lib/validate'
import { engineerIdParam } from './engineer-schema'
import { getEngineer } from './engineer-service'

export const engineerRoutes = (db: Db) =>
  new Hono().get('/:id', async (c) => {
    const { id } = parseOrThrow(engineerIdParam, c.req.param())
    return c.json(await getEngineer(db, id))
  })

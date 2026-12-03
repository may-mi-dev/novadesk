import { Hono } from 'hono'
import type { Db } from '../../db/client'
import { parseOrThrow } from '../../lib/validate'
import { contractIdParam, listContractsQuery } from './contract-schema'
import { getContract, listContracts } from './contract-service'

export const contractRoutes = (db: Db) =>
  new Hono()
    .get('/', async (c) => {
      const query = parseOrThrow(listContractsQuery, c.req.query())
      return c.json({ items: await listContracts(db, query) })
    })
    .get('/:id', async (c) => {
      const { id } = parseOrThrow(contractIdParam, c.req.param())
      return c.json(await getContract(db, id))
    })

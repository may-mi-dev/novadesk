import { Hono } from 'hono'
import type { Db } from '../../db/client'
import { parseOrThrow } from '../../lib/validate'
import { customerIdParam } from './customer-schema'
import { getCustomer, listCustomers } from './customer-service'

export const customerRoutes = (db: Db) =>
  new Hono()
    .get('/', async (c) => c.json({ items: await listCustomers(db) }))
    .get('/:id', async (c) => {
      const { id } = parseOrThrow(customerIdParam, c.req.param())
      return c.json(await getCustomer(db, id))
    })

/** Controladores de clientes, crédito e historial de compras (HU-18, HU-19, HU-36). */
import type { Request, Response } from 'express';
import { businessIdOf } from '../middleware/require-auth.middleware.js';
import type { ForBusiness } from '../types/tenant.js';
import type { SalesService } from '../services/sales.service.js';
import type { CustomersService } from '../services/customers.service.js';
import {
  CUSTOMER_HISTORY_PAGE_SIZE,
  createCustomerSchema,
  customerHistoryQuerySchema,
} from '../validators/customers.validator.js';
import { customerIdParamSchema } from '../validators/credit.validator.js';

/** Controlador de clientes y su historial de compras (HU-18, HU-36). */
export class CustomersController {
  /** Los services se construyen con el negocio de la sesión en cada petición. */
  constructor(
    private readonly serviceFor: ForBusiness<CustomersService>,
    private readonly salesFor: ForBusiness<SalesService>,
  ) {}

  /** `GET /api/customers` — clientes activos con su saldo. */
  async list(_req: Request, res: Response): Promise<void> {
    res.status(200).json({ data: await this.serviceFor(businessIdOf(res)).listActiveCustomers() });
  }

  /** `POST /api/customers` — crea un cliente. */
  async create(req: Request, res: Response): Promise<void> {
    const input = createCustomerSchema.parse(req.body);

    res.status(201).json({ data: await this.serviceFor(businessIdOf(res)).createCustomer(input) });
  }

  /** `GET /api/customers/:id/history?type=&page=` — compras y estado de cada fiado. */
  async history(req: Request, res: Response): Promise<void> {
    const { id } = customerIdParamSchema.parse(req.params);
    const query = customerHistoryQuerySchema.parse(req.query);
    const filter = { ...query, pageSize: CUSTOMER_HISTORY_PAGE_SIZE };

    res.setHeader('Cache-Control', 'no-store');
    res
      .status(200)
      .json({ data: await this.salesFor(businessIdOf(res)).getCustomerHistory(id, filter) });
  }
}
